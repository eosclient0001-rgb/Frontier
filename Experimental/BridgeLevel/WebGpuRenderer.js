// WEBGPURENDERER.JS
// 🌉 Primary renderer: raw WebGPU. One instanced pipeline draws every box and tube of the bridge, a depth-only
//    pass feeds a 2048² PCF shadow map that follows the camera, then water and a procedural sky close the frame.
//    Shared uniform block (288 B) is mirrored 1:1 by the WebGL2 fallback.

export const GlobalFloats = 72;   // 288 bytes — see AssembleGlobals in Main.js

const Wgsl = /* wgsl */`
struct Globals {
    ViewProj       : mat4x4f,
    LightViewProj  : mat4x4f,
    CameraPosTime  : vec4f,
    SunDirPad      : vec4f,
    SunColorPad    : vec4f,
    HemiSkyPad     : vec4f,
    HemiGroundPad  : vec4f,
    FogColorDens   : vec4f,
    CamFwdAspect   : vec4f,
    CamRightTan    : vec4f,
    CamUpPad       : vec4f,
    ScreenSize     : vec4f,
};

struct VertexIn {
    @location(0) Pos    : vec3f,
    @location(1) Normal : vec3f,
    @location(2) Model0 : vec4f,
    @location(3) Model1 : vec4f,
    @location(4) Model2 : vec4f,
    @location(5) Model3 : vec4f,
    @location(6) Norm0  : vec4f,
    @location(7) Norm1  : vec4f,
    @location(8) Norm2  : vec4f,
    @location(9) Tint   : vec4f,
};

struct VertexOut {
    @builtin(position) Clip : vec4f,
    @location(0) World : vec3f,
    @location(1) Normal : vec3f,
    @location(2) Tint : vec4f,
};

@group(0) @binding(0) var<uniform> G : Globals;
@group(0) @binding(1) var ShadowTex : texture_depth_2d;
@group(0) @binding(2) var ShadowCmp : sampler_comparison;

@vertex fn VsSolid(In : VertexIn) -> VertexOut {
    let Model = mat4x4f(In.Model0, In.Model1, In.Model2, In.Model3);
    let World = (Model * vec4f(In.Pos, 1.0)).xyz;
    var Out : VertexOut;
    Out.Clip = G.ViewProj * vec4f(World, 1.0);
    Out.World = World;
    Out.Normal = normalize((In.Norm0.xyz * In.Normal.x) + (In.Norm1.xyz * In.Normal.y) + (In.Norm2.xyz * In.Normal.z));
    Out.Tint = In.Tint;
    return Out;
}

@vertex fn VsDepth(In : VertexIn) -> @builtin(position) vec4f {
    let Model = mat4x4f(In.Model0, In.Model1, In.Model2, In.Model3);
    return G.LightViewProj * (Model * vec4f(In.Pos, 1.0));
}

fn ShadowAt(World : vec3f) -> f32 {
    let Clip = G.LightViewProj * vec4f(World, 1.0);
    let Ndc = Clip.xyz / Clip.w;
    let Uv = vec2f(Ndc.x * 0.5 + 0.5, 0.5 - Ndc.y * 0.5);
    // 📝 textureSampleCompare requires uniform control flow: no early-out on the frustum bounds.
    //    UV clamps to the sampler edge, the depth ref clamps into [0,1], and the outside case folds
    //    back to fully-lit arithmetically through the Inside factor.
    var Sum = 0.0;
    let Texel = 1.0 / 2048.0;
    let Depth = clamp(Ndc.z - 0.0008, 0.0, 1.0);
    for (var Dy = -1; Dy <= 1; Dy++) {
        for (var Dx = -1; Dx <= 1; Dx++) {
            Sum += textureSampleCompare(ShadowTex, ShadowCmp, Uv + vec2f(f32(Dx), f32(Dy)) * Texel, Depth);
        }
    }
    let Inside = step(abs(Ndc.x), 0.999) * step(abs(Ndc.y), 0.999) * step(0.001, Ndc.z) * step(Ndc.z, 0.999);
    return mix(1.0, Sum / 9.0, Inside);
}

fn Shade(World : vec3f, N : vec3f, Albedo : vec3f, Emissive : f32) -> vec3f {
    let L = G.SunDirPad.xyz;
    let V = normalize(G.CameraPosTime.xyz - World);
    let Diff = max(dot(N, L), 0.0);
    let Hemi = mix(G.HemiGroundPad.xyz, G.HemiSkyPad.xyz, N.y * 0.5 + 0.5);
    let Sh = ShadowAt(World);
    let Hv = normalize(L + V);
    let SpecTerm = pow(max(dot(N, Hv), 0.0), 46.0) * 0.35 * Sh;
    var Col = Albedo * (Hemi * 0.9 + G.SunColorPad.xyz * Diff * Sh * 1.2) + G.SunColorPad.xyz * SpecTerm + Albedo * Emissive;
    let Dist = length(G.CameraPosTime.xyz - World);
    let Fog = 1.0 - exp2(-Dist * G.FogColorDens.w * 1.442695);
    Col = mix(Col, G.FogColorDens.xyz, clamp(Fog, 0.0, 1.0));
    return pow(max(Col, vec3f(0.0)), vec3f(1.0 / 2.2));
}

@fragment fn FsSolid(In : VertexOut) -> @location(0) vec4f {
    return vec4f(Shade(In.World, normalize(In.Normal), In.Tint.rgb, In.Tint.a), 1.0);
}

// ---- Water ----------------------------------------------------------------------------------------------------------
struct WaterOut {
    @builtin(position) Clip : vec4f,
    @location(0) World : vec3f,
    @location(1) Slope : vec2f,
};

@vertex fn VsWater(@location(0) Grid : vec2f) -> WaterOut {
    let T = G.CameraPosTime.w;
    let X = Grid.x;
    let Z = Grid.y;
    let Fade = exp2(-distance(G.CameraPosTime.xyz, vec3f(X, -62.0, Z)) * 0.0016);
    var Y = -62.0;
    Y += Fade * (0.45 * sin(X * 0.0698 + T * 0.9 + Z * 0.021)
           +     0.26 * sin(Z * 0.1337 - T * 1.24 + X * 0.031));
    let Dx = Fade * (0.45 * 0.0698 * cos(X * 0.0698 + T * 0.9 + Z * 0.021)
           +         0.26 * 0.031 * cos(Z * 0.1337 - T * 1.24 + X * 0.031));
    let Dz = Fade * (0.45 * 0.021 * cos(X * 0.0698 + T * 0.9 + Z * 0.021)
           +         0.26 * 0.1337 * cos(Z * 0.1337 - T * 1.24 + X * 0.031));
    var Out : WaterOut;
    Out.Clip = G.ViewProj * vec4f(X, Y, Z, 1.0);
    Out.World = vec3f(X, Y, Z);
    Out.Slope = vec2f(Dx, Dz);
    return Out;
}

@fragment fn FsWater(In : WaterOut) -> @location(0) vec4f {
    let T = G.CameraPosTime.w;
    let Dist0 = distance(G.CameraPosTime.xyz, In.World);
    let RippleFade = exp2(-Dist0 * 0.0032);
    // 📝 Decorrelated directions: axis-aligned ripples interfere into a visible chevron moiré.
    let RippleX = (0.10 * cos(In.World.x * 0.49 + In.World.z * 0.29 + T * 1.7)
                 + 0.05 * cos(In.World.x * 1.13 - In.World.z * 0.61 - T * 2.3)) * RippleFade;
    let RippleZ = (0.10 * cos(In.World.z * 0.53 - In.World.x * 0.27 - T * 1.4)
                 + 0.05 * cos(In.World.z * 1.21 + In.World.x * 0.57 + T * 2.1)) * RippleFade;
    let N = normalize(vec3f(-In.Slope.x + RippleX, 1.0, -In.Slope.y + RippleZ));
    let V = normalize(G.CameraPosTime.xyz - In.World);
    let Fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
    let Deep = vec3f(0.045, 0.10, 0.14);
    var Col = mix(Deep, G.FogColorDens.xyz * 0.85, Fres * 0.75);
    let R = reflect(-V, N);
    let SunHit = max(dot(R, G.SunDirPad.xyz), 0.0);
    Col += G.SunColorPad.xyz * (pow(SunHit, 700.0) * 2.4 + pow(SunHit, 28.0) * 0.10);
    Col *= (G.HemiSkyPad.xyz + vec3f(1.0)) * 0.55;
    let Dist = Dist0;
    let Fog = 1.0 - exp2(-Dist * G.FogColorDens.w * 1.442695);
    Col = mix(Col, G.FogColorDens.xyz, clamp(Fog, 0.0, 1.0));
    return vec4f(pow(max(Col, vec3f(0.0)), vec3f(1.0 / 2.2)), 1.0);
}

// ---- Sky ------------------------------------------------------------------------------------------------------------
@vertex fn VsSky(@builtin(vertex_index) I : u32) -> @builtin(position) vec4f {
    var Pos = array<vec2f, 3>(vec2f(-1.0, -3.0), vec2f(3.0, 1.0), vec2f(-1.0, 1.0));
    return vec4f(Pos[I], 0.9999, 1.0);
}

@fragment fn FsSky(@builtin(position) Fc : vec4f) -> @location(0) vec4f {
    let Ndc = vec2f(Fc.x / G.ScreenSize.x * 2.0 - 1.0, 1.0 - Fc.y / G.ScreenSize.y * 2.0);
    let Dir = normalize(G.CamFwdAspect.xyz
        + G.CamRightTan.xyz * (Ndc.x * G.CamRightTan.w * G.CamFwdAspect.w)
        + G.CamUpPad.xyz * (Ndc.y * G.CamRightTan.w));
    let Up = max(Dir.y, 0.0);
    let Zenith = vec3f(0.10, 0.20, 0.38);
    var Col = mix(G.FogColorDens.xyz, Zenith, pow(Up, 0.55));
    let SunHit = max(dot(Dir, G.SunDirPad.xyz), 0.0);
    Col += G.SunColorPad.xyz * (pow(SunHit, 900.0) * 3.2 + pow(SunHit, 18.0) * 0.22);
    Col = mix(Col, G.FogColorDens.xyz * 1.05, pow(1.0 - Up, 6.0) * 0.6);
    return vec4f(pow(max(Col, vec3f(0.0)), vec3f(1.0 / 2.2)), 1.0);
}
`;

//------------------------------------------------------------------------------------------------------------------------

export async function CreateWebGpuRenderer(Canvas)
{
    if (!navigator.gpu) throw new Error('WebGPU API missing');
    const Adapter = await navigator.gpu.requestAdapter();
    if (!Adapter) throw new Error('WebGPU adapter unavailable');
    const Device = await Adapter.requestDevice();
    const Format = navigator.gpu.getPreferredCanvasFormat();

    // 📝 Validate the WGSL before configuring the canvas: a canvas that has a 'webgpu' context can never hand
    //    out a 'webgl2' one, so every fallible step must run before getContext — the WebGL2 fallback depends on it.
    const Module = Device.createShaderModule({ code: Wgsl });
    const Compiled = await Module.getCompilationInfo();
    const Broken = Compiled.messages.filter((Note) => Note.type === 'error');
    if (Broken.length)
        throw new Error('WGSL ' + Broken.map((N) => `${N.lineNum}:${N.linePos} ${N.message}`).join(' · '));

    const InstanceAttribs = [2, 3, 4, 5, 6, 7, 8, 9].map((Location, I) => ({
        shaderLocation: Location, offset: I * 16, format: 'float32x4',
    }));
    const BufferLayouts = [
        { arrayStride: 24, attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x3' },
            { shaderLocation: 1, offset: 12, format: 'float32x3' }] },
        { arrayStride: 128, stepMode: 'instance', attributes: InstanceAttribs },
    ];

    const UniformBuffer = Device.createBuffer({ size: 288, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

    // Bind group 0: globals + shadow map (used by solid pipelines).
    const SolidLayout = Device.createBindGroupLayout({ entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
        { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'comparison' } },
    ] });
    const PlainLayout = Device.createBindGroupLayout({ entries: [
        { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
    ] });

    const ShadowTexture = Device.createTexture({ size: [2048, 2048], format: 'depth32float',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    const ShadowView = ShadowTexture.createView();
    const ShadowSampler = Device.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });

    const SolidGroup = Device.createBindGroup({ layout: SolidLayout, entries: [
        { binding: 0, resource: { buffer: UniformBuffer } },
        { binding: 1, resource: ShadowView },
        { binding: 2, resource: ShadowSampler },
    ] });
    const PlainGroup = Device.createBindGroup({ layout: PlainLayout, entries: [
        { binding: 0, resource: { buffer: UniformBuffer } },
    ] });

    const SolidPipelineLayout = Device.createPipelineLayout({ bindGroupLayouts: [SolidLayout] });
    const PlainPipelineLayout = Device.createPipelineLayout({ bindGroupLayouts: [PlainLayout] });

    const DepthStencil = { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' };
    Device.pushErrorScope('validation');
    const SolidPipeline = Device.createRenderPipeline({
        layout: SolidPipelineLayout,
        vertex: { module: Module, entryPoint: 'VsSolid', buffers: BufferLayouts },
        fragment: { module: Module, entryPoint: 'FsSolid', targets: [{ format: Format }] },
        primitive: { topology: 'triangle-list', cullMode: 'back' },
        depthStencil: DepthStencil,
        multisample: { count: 4 },
    });
    const DepthPipeline = Device.createRenderPipeline({
        layout: PlainPipelineLayout,
        vertex: { module: Module, entryPoint: 'VsDepth', buffers: BufferLayouts },
        primitive: { topology: 'triangle-list', cullMode: 'back' },
        depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less',
            depthBias: 3, depthBiasSlopeScale: 2.2 },
    });
    const WaterPipeline = Device.createRenderPipeline({
        layout: PlainPipelineLayout,
        vertex: { module: Module, entryPoint: 'VsWater', buffers: [
            { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }] },
        fragment: { module: Module, entryPoint: 'FsWater', targets: [{ format: Format }] },
        primitive: { topology: 'triangle-list', cullMode: 'none' },
        depthStencil: DepthStencil,
        multisample: { count: 4 },
    });
    const SkyPipeline = Device.createRenderPipeline({
        layout: PlainPipelineLayout,
        vertex: { module: Module, entryPoint: 'VsSky' },
        fragment: { module: Module, entryPoint: 'FsSky', targets: [{ format: Format }] },
        primitive: { topology: 'triangle-list', cullMode: 'none' },
        depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'less-equal' },
        multisample: { count: 4 },
    });
    const Invalid = await Device.popErrorScope();
    if (Invalid) throw new Error('WebGPU pipeline validation: ' + Invalid.message);

    const Context = Canvas.getContext('webgpu');
    Context.configure({ device: Device, format: Format, alphaMode: 'opaque' });

    let ColorTexture = null, DepthTexture = null, Width = 0, Height = 0;

    function EnsureTargets()
    {
        const W = Math.max(8, Math.floor(Canvas.width)), H = Math.max(8, Math.floor(Canvas.height));
        if (W === Width && H === Height) return;
        Width = W; Height = H;
        ColorTexture?.destroy(); DepthTexture?.destroy();
        ColorTexture = Device.createTexture({ size: [W, H], format: Format, sampleCount: 4,
            usage: GPUTextureUsage.RENDER_ATTACHMENT });
        DepthTexture = Device.createTexture({ size: [W, H], format: 'depth24plus', sampleCount: 4,
            usage: GPUTextureUsage.RENDER_ATTACHMENT });
    }

    const State = { BoxVertex: null, TubeVertex: null, WaterVertex: null, BoxCount: 0, TubeCount: 0,
        BoxStatic: 0, BoxTotal: 0, IndexFormat: 'uint16' };

    function GeometryBuffer(Verts, Indices, InstanceData, StaticCount, ExtraInstances)
    {
        const Vertex = Device.createBuffer({ size: Verts.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
        Device.queue.writeBuffer(Vertex, 0, Verts);
        const Index = Device.createBuffer({ size: Indices.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
        Device.queue.writeBuffer(Index, 0, Indices);
        const Total = StaticCount + ExtraInstances;
        const Instance = Device.createBuffer({ size: Math.max(128, Total * 128), usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
        if (InstanceData) Device.queue.writeBuffer(Instance, 0, InstanceData);
        return { Vertex, Index, Instance, IndexCount: Indices.length, StaticCount, Total };
    }

    return {
        Name: 'WebGPU',
        Upload(Scene)
        {
            State.Box = GeometryBuffer(Scene.BoxVerts, Scene.BoxIndex, Scene.BoxInstances, Scene.BoxInstanceCount, Scene.MaxCarInstances);
            State.Tube = GeometryBuffer(Scene.TubeVerts, Scene.TubeIndex, Scene.TubeInstances, Scene.TubeInstanceCount, 0);
            const WaterVertex = Device.createBuffer({ size: Scene.WaterVerts.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
            Device.queue.writeBuffer(WaterVertex, 0, Scene.WaterVerts);
            const WaterIndex = Device.createBuffer({ size: Scene.WaterIndex.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
            Device.queue.writeBuffer(WaterIndex, 0, Scene.WaterIndex);
            State.Water = { Vertex: WaterVertex, Index: WaterIndex, IndexCount: Scene.WaterIndex.length };
        },
        Render(Globals, CarData, CarFloatCount)
        {
            EnsureTargets();
            Device.queue.writeBuffer(UniformBuffer, 0, Globals);
            if (CarFloatCount > 0)
                Device.queue.writeBuffer(State.Box.Instance, State.Box.StaticCount * 128, CarData, 0, CarFloatCount);
            const CarInstances = Math.floor(CarFloatCount / 32);

            const Encoder = Device.createCommandEncoder();
            // 1. Shadow depth pass.
            const DepthPass = Encoder.beginRenderPass({ colorAttachments: [], depthStencilAttachment: {
                view: ShadowView, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
            DepthPass.setPipeline(DepthPipeline);
            DepthPass.setBindGroup(0, PlainGroup);
            for (const Part of [State.Box, State.Tube])
            {
                const Count = Part.StaticCount + (Part === State.Box ? CarInstances : 0);
                DepthPass.setVertexBuffer(0, Part.Vertex);
                DepthPass.setVertexBuffer(1, Part.Instance);
                DepthPass.setIndexBuffer(Part.Index, State.IndexFormat);
                DepthPass.drawIndexed(Part.IndexCount, Count);
            }
            DepthPass.end();
            // 2. Main pass: sky → solids → water.
            const Pass = Encoder.beginRenderPass({
                colorAttachments: [{ view: ColorTexture.createView(), resolveTarget: Context.getCurrentTexture().createView(),
                    clearValue: { r: 0, g: 0, b: 0, a: 1 }, loadOp: 'clear', storeOp: 'discard' }],
                depthStencilAttachment: { view: DepthTexture.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
            Pass.setPipeline(SkyPipeline);
            Pass.setBindGroup(0, PlainGroup);
            Pass.draw(3);
            Pass.setPipeline(SolidPipeline);
            Pass.setBindGroup(0, SolidGroup);
            for (const Part of [State.Box, State.Tube])
            {
                const Count = Part.StaticCount + (Part === State.Box ? CarInstances : 0);
                Pass.setVertexBuffer(0, Part.Vertex);
                Pass.setVertexBuffer(1, Part.Instance);
                Pass.setIndexBuffer(Part.Index, State.IndexFormat);
                Pass.drawIndexed(Part.IndexCount, Count);
            }
            Pass.setPipeline(WaterPipeline);
            Pass.setBindGroup(0, PlainGroup);
            Pass.setVertexBuffer(0, State.Water.Vertex);
            Pass.setIndexBuffer(State.Water.Index, State.IndexFormat);
            Pass.drawIndexed(State.Water.IndexCount);
            Pass.end();
            Device.queue.submit([Encoder.finish()]);
        },
    };
}

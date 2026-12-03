// MAIN.JS
// 🌉 Boot, camera, HUD and the frame loop for Level 1 — the giant suspension bridge. WebGPU first, WebGL2 fallback.
//    Owns the golden-hour mood constants and the 288-byte Globals block both renderers share.

import { Add, Clamp, Cross, Hex, LookAt, Multiply, Normalize, Ortho, Perspective, Scale, Sub } from './BridgeMath.js';
import { AssembleBridge, CarBoxes, SpawnTraffic, Spec, StepTraffic, UnitBox, UnitCylinder, WaterGrid } from './BridgeScene.js';
import { CreateWebGpuRenderer } from './WebGpuRenderer.js';
import { CreateWebGlRenderer } from './WebGlRenderer.js';

const Find = (Id) => document.getElementById(Id);

//------------------------------------------------------------------------------------------------------------------------
//                                                    GOLDEN-HOUR MOOD
//------------------------------------------------------------------------------------------------------------------------

const SunDir = Normalize([-0.55, 0.30, -0.72]);           // toward the sun
const SunColor = [1.30, 0.92, 0.58];
const HemiSky = [0.22, 0.28, 0.40];
const HemiGround = [0.17, 0.13, 0.11];
const FogColor = [0.385, 0.30, 0.245];
const FogDensity = 0.00027;
const FovY = 55 * Math.PI / 180;

//------------------------------------------------------------------------------------------------------------------------
//                                                    CAMERA
//------------------------------------------------------------------------------------------------------------------------

const Camera = { Target: [0, 8, 0], Radius: 820, Yaw: -2.38, Pitch: 0.20 };
const Presets = {
    Overview:  { Target: [0, 8, 0],     Radius: 820, Yaw: -2.38, Pitch: 0.20 },
    DeckRun:   { Target: [80, 3, 0],    Radius: 48,  Yaw: 1.01,  Pitch: 0.06 },
    TowerTop:  { Target: [300, 42, 0],  Radius: 240, Yaw: -2.40, Pitch: 0.16 },
    Anchorage: { Target: [490, 6, 0],   Radius: 200, Yaw: -1.90, Pitch: 0.10 },
    Underside: { Target: [0, -12, 0],   Radius: 330, Yaw: -2.00, Pitch: -0.06 },
};
let IdleTime = 99;

function CameraEye()
{
    const Cp = Math.cos(Camera.Pitch);
    return Add(Camera.Target, Scale([Math.sin(Camera.Yaw) * Cp, Math.sin(Camera.Pitch), Math.cos(Camera.Yaw) * Cp], Camera.Radius));
}

function AssembleGlobals(ZeroToOne, Time, Aspect, Width, Height)
{
    const Eye = CameraEye();
    const View = LookAt(Eye, Camera.Target, [0, 1, 0]);
    const Proj = Perspective(FovY, Aspect, 0.5, 6000, ZeroToOne);
    const ViewProj = Multiply(Proj, View);
    // Shadow frustum follows the camera focus (clamped to the bridge).
    const Focus = [Clamp(Camera.Target[0], -540, 540), 0, Clamp(Camera.Target[2], -60, 60)];
    const LightEye = Sub(Focus, Scale(SunDir, 420));
    const LightView = LookAt(LightEye, Focus, [0, 1, 0]);
    const LightProj = Ortho(-280, 280, -280, 280, 40, 950, ZeroToOne);
    const LightViewProj = Multiply(LightProj, LightView);
    const Forward = Normalize(Sub(Camera.Target, Eye));
    const Right = Normalize(Cross(Forward, [0, 1, 0]));
    const Up = Cross(Right, Forward);

    const G = new Float32Array(72);
    G.set(ViewProj, 0); G.set(LightViewProj, 16);
    G.set([...Eye, Time], 32);
    G.set([...SunDir, 0], 36);
    G.set([...SunColor, 0], 40);
    G.set([...HemiSky, 0], 44);
    G.set([...HemiGround, 0], 48);
    G.set([...FogColor, FogDensity], 52);
    G.set([...Forward, Aspect], 56);
    G.set([...Right, Math.tan(FovY / 2)], 60);
    G.set([...Up, 0], 64);
    G.set([Width, Height, 0, 0], 68);
    return G;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    BOOT
//------------------------------------------------------------------------------------------------------------------------

async function Boot()
{
    const Canvas = Find('BridgeCanvas');
    let Renderer, ZeroToOne;
    try
    {
        Renderer = await CreateWebGpuRenderer(Canvas);
        ZeroToOne = true;
    }
    catch (Problem)
    {
        console.warn('[BridgeLevel] WebGPU unavailable, falling back to WebGL2:', Problem.message);
        Renderer = await CreateWebGlRenderer(Canvas);
        ZeroToOne = false;
    }

    const Bridge = AssembleBridge();
    const Box = UnitBox(), Tube = UnitCylinder(), Water = WaterGrid();
    const Cars = SpawnTraffic(34);
    const MaxCarInstances = 40 * 5;

    const Pack = (List) =>
    {
        const Out = new Float32Array(List.length * 32);
        List.forEach((Item, I) =>
        {
            const At = I * 32;
            Out.set(Item.Model, At); Out.set(Item.Normal, At + 16);
            Out[At + 28] = Item.Color[0]; Out[At + 29] = Item.Color[1]; Out[At + 30] = Item.Color[2];
            Out[At + 31] = Item.Emissive;
        });
        return Out;
    };

    Renderer.Upload({
        BoxVerts: Box.Verts, BoxIndex: Box.Index,
        TubeVerts: Tube.Verts, TubeIndex: Tube.Index,
        BoxInstances: Pack(Bridge.Boxes), BoxInstanceCount: Bridge.Boxes.length,
        TubeInstances: Pack(Bridge.Tubes), TubeInstanceCount: Bridge.Tubes.length,
        WaterVerts: Water.Verts, WaterIndex: Water.Index,
        MaxCarInstances,
    });

    const CarFloats = new Float32Array(MaxCarInstances * 32);

    // HUD + presets.
    Find('BackendPill').textContent = Renderer.Name === 'WebGPU' ? 'WebGPU' : 'WebGL2 fallback';
    Find('BackendPill').classList.add(Renderer.Name === 'WebGPU' ? 'Gpu' : 'Gl');
    Find('StatInstances').textContent = `${(Bridge.Boxes.length + Bridge.Tubes.length).toLocaleString()} parts`;
    Find('StatSpan').textContent = `${Spec.MainSpan} m main span · ${Spec.RoadEndX * 2 / 1000} km deck`;
    for (const [Name, Preset] of Object.entries(Presets))
    {
        const Key = document.createElement('button');
        Key.className = 'PresetKey';
        Key.textContent = Name.replace(/([A-Z])/g, ' $1').trim();
        Key.addEventListener('click', () => { Object.assign(Camera, Preset); IdleTime = 0; });
        Find('PresetRow').appendChild(Key);
    }

    // Orbit / pan / zoom.
    let Drag = null;
    Canvas.addEventListener('pointerdown', (Press) =>
    {
        Drag = { X: Press.clientX, Y: Press.clientY, Pan: Press.button === 2 || Press.shiftKey };
        Canvas.setPointerCapture(Press.pointerId);
        IdleTime = 0;
    });
    Canvas.addEventListener('pointermove', (Press) =>
    {
        if (!Drag) return;
        const Dx = Press.clientX - Drag.X, Dy = Press.clientY - Drag.Y;
        Drag.X = Press.clientX; Drag.Y = Press.clientY;
        if (Drag.Pan)
        {
            const Eye = CameraEye();
            const Right = Normalize(Cross(Normalize(Sub(Camera.Target, Eye)), [0, 1, 0]));
            Camera.Target = Add(Camera.Target, Scale(Right, -Dx * Camera.Radius * 0.0016));
            Camera.Target[1] = Clamp(Camera.Target[1] + Dy * Camera.Radius * 0.0016, -50, 120);
            Camera.Target[0] = Clamp(Camera.Target[0], -700, 700);
        }
        else
        {
            Camera.Yaw += Dx * 0.0052;
            Camera.Pitch = Clamp(Camera.Pitch + Dy * 0.0052, -0.25, 1.35);
        }
        IdleTime = 0;
    });
    Canvas.addEventListener('pointerup', () => Drag = null);
    Canvas.addEventListener('contextmenu', (E) => E.preventDefault());
    Canvas.addEventListener('wheel', (Roll) =>
    {
        Camera.Radius = Clamp(Camera.Radius * Math.pow(1.0011, Roll.deltaY), 26, 2600);
        IdleTime = 0;
    }, { passive: true });

    const Resize = () =>
    {
        const Dpr = Math.min(2, window.devicePixelRatio || 1);
        Canvas.width = Math.floor(Canvas.clientWidth * Dpr);
        Canvas.height = Math.floor(Canvas.clientHeight * Dpr);
    };
    new ResizeObserver(Resize).observe(Canvas);
    Resize();

    // Frame loop.
    let Last = performance.now(), Frames = 0, FpsAt = Last;
    function Frame(Now)
    {
        const Delta = Math.min(0.05, (Now - Last) / 1000);
        Last = Now;
        IdleTime += Delta;
        if (IdleTime > 5) Camera.Yaw += Delta * 0.035;                    // slow showcase drift when hands-off
        StepTraffic(Cars, Delta);
        const CarCount = CarBoxes(Cars, CarFloats, 0);
        Renderer.Render(AssembleGlobals(ZeroToOne, Now / 1000, Canvas.width / Canvas.height, Canvas.width, Canvas.height),
            CarFloats, CarCount);
        Frames++;
        if (Now - FpsAt > 500) { Find('StatFps').textContent = `${Math.round(Frames * 1000 / (Now - FpsAt))} fps`; Frames = 0; FpsAt = Now; }
        requestAnimationFrame(Frame);
    }
    requestAnimationFrame(Frame);

    window.BridgeLevel = { Renderer, Camera, Spec, Cars };
    document.body.classList.add('Live');
}

Boot().catch((Problem) =>
{
    console.error(Problem);
    Find('BackendPill').textContent = 'No GPU backend';
    Find('BootError').hidden = false;
    Find('BootError').textContent = `Could not start WebGPU or WebGL2: ${Problem.message}`;
});

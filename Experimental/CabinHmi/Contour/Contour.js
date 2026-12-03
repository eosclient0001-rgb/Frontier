// CONTOUR — CABIN HMI PROTOTYPE A
// 🧩 Off-road trail display as an Android-style launcher: a paged home grid with live widgets, a dock, an app tray
//    with search, recents and a back/home/recents rail. Every app acts on the ControlVehicle in the bracketed 3D
//    viewport — terrain response, suspension, drivetrain and powertrain show it in a glowing edge wireframe.

import { THREE, AssembleVehicle, DefaultFinish, PanelEnvironment, Family, EaseColour } from '../Shared/VehicleAssembly.js';
import { FitDisplay, CameraOrbit, ProjectAnchor, RollNumber, BindRipples, ClockText, RunLoop } from '../Shared/DisplayKit.js';
import { Powertrain, DriveStyles } from '../Shared/Powertrain.js';
import { MountLamps, BindLampControls, SyncTelltales } from '../Shared/LampRig.js';
import { OpenLink } from '../Shared/CabinLink.js';
import { MountLauncher, ZoomFromIcon } from '../Shared/AppLauncher.js';
import { MountEdges } from '../Shared/EdgeRig.js';
import { SuspensionApp, DrivetrainApp, PowertrainApp, NavigateApp, TyresApp, ClimateApp, MediaApp, SettingsApp } from '../Shared/VehicleApps.js';

// Powertrain and cabin link (see POWERTRAIN AND CABIN LINK below): declared first so every section can read them.
const Train = new Powertrain({ Ratios: [4.2, 2.6, 1.8, 1.36, 1.06, 0.86, 0.7], Final: 3.73, Redline: 6800, Limit: 7300, Mass: 2100, PeakTorque: 620 });
const Link  = OpenLink('Contour');
let Motion = Train, LampSent = 0;                                   // Motion: the live drive readings (link or own)

//------------------------------------------------------------------------------------------------------------------------
//                                                    CONSTANTS
//------------------------------------------------------------------------------------------------------------------------

const DisplayWidth  = 1600, DisplayHeight = 900;
const ViewWidth     = 1176, ViewHeight    = 764;
const Amethyst      = new THREE.Color('#a970ff');
const Verdant       = new THREE.Color('#42f5a1');

const Element = (Html) => { const Host = document.createElement('div'); Host.innerHTML = Html.trim(); return Host.firstChild; };

const DriveModes = [
    { Name: 'Trail', Lead: 'Balanced throttle, open differentials.',            Throttle: 60, Traction: 55, Stability: 80, Crawl: 20, Pressure: 2.1, Ride: 0,     Locks: [false, false], Transfer: 'High' },
    { Name: 'Rock',  Lead: 'Soft throttle, both axles locked, body lifted.',    Throttle: 25, Traction: 92, Stability: 40, Crawl: 95, Pressure: 1.6, Ride: 0.08,  Locks: [true, true],   Transfer: 'Low'  },
    { Name: 'Sand',  Lead: 'Eager throttle, aired down, rear axle locked.',     Throttle: 88, Traction: 70, Stability: 30, Crawl: 40, Pressure: 1.2, Ride: 0,     Locks: [false, true],  Transfer: 'High' },
    { Name: 'Mud',   Lead: 'Wheel-speed tolerant, rear locked, body lifted.',   Throttle: 72, Traction: 86, Stability: 35, Crawl: 60, Pressure: 1.6, Ride: 0.08,  Locks: [false, true],  Transfer: 'Low'  },
    { Name: 'Snow',  Lead: 'Gentle throttle map, early stability correction.',  Throttle: 34, Traction: 66, Stability: 92, Crawl: 30, Pressure: 2.0, Ride: 0,     Locks: [false, false], Transfer: 'High' },
];

const HomePreset = { Target: [0, 0.8, 0], Radius: 11.5, Yaw: 0.85, Pitch: 0.24 };
const CameraPresets = {
    Terrain:    { Target: [0, 0.8, 0],   Radius: 10.5, Yaw: 0.95,               Pitch: 0.26 },
    Suspension: { Target: [0, 0.7, 0],   Radius: 10,   Yaw: Math.PI / 2,        Pitch: 0.1  },
    Drivetrain: { Target: [0, 0.35, 0],  Radius: 12,   Yaw: 2.25,               Pitch: 0.08 },
    Powertrain: { Target: [0.9, 0.7, 0], Radius: 9,    Yaw: 0.45,               Pitch: 0.22 },
    Navigate:   { Target: [0, 0, 0],     Radius: 14,   Yaw: 0.4,                Pitch: 1.02 },
    Tyres:      { Target: [0, 0.3, 0],   Radius: 15.5, Yaw: -Math.PI / 2,       Pitch: 1.43 },
    Tilt:       { Target: [0, 0.9, 0],   Radius: 9.5,  Yaw: Math.PI / 2 - 0.35, Pitch: 0.1  },
    Sensors:    { Target: [0, 0.2, 0],   Radius: 19,   Yaw: -Math.PI / 2,       Pitch: 1.45 },
    Lights:     { Target: [2.6, 0.5, 0], Radius: 12.5, Yaw: 0.78,               Pitch: 0.24 },
    Climate:    { Target: [0, 1, 0],     Radius: 8.5,  Yaw: 2.65,               Pitch: 0.3  },
    Media:      { Target: [1.4, 0.6, 0], Radius: 8.5,  Yaw: 0.12,               Pitch: 0.16 },
    Vehicle:    { Target: [0, 0.85, 0],  Radius: 9.2,  Yaw: 2.35,               Pitch: 0.18 },
    Settings:   { Target: [0, 0.8, 0],   Radius: 10,   Yaw: -0.65,              Pitch: 0.3  },
};
const AppTitles = {
    Terrain: 'Terrain Response', Suspension: 'Suspension', Drivetrain: 'Drivetrain', Powertrain: 'Powertrain',
    Navigate: 'Navigate', Tyres: 'Tyre Pressure', Tilt: 'Articulation', Sensors: 'Proximity Field',
    Lights: 'Trail Lamps', Climate: 'Climate', Media: 'Media', Vehicle: 'Vehicle', Settings: 'Settings',
};
const WireApps  = new Set(['Suspension', 'Drivetrain', 'Powertrain']);   // apps that light the edge wireframe
const WireLive  = () => Condition.Skin === 'xray' || WireApps.has(Condition.App);
const WheelNames = ['Front left', 'Front right', 'Rear left', 'Rear right'];

//------------------------------------------------------------------------------------------------------------------------
//                                                    DOCUMENT
//------------------------------------------------------------------------------------------------------------------------

const Display     = document.getElementById('Display');
const Viewport    = document.getElementById('Viewport');
const WindowStack = document.getElementById('WindowStack');
const Find        = (Id) => document.getElementById(Id);
FitDisplay(Display, DisplayWidth, DisplayHeight);
BindRipples(Display);

//------------------------------------------------------------------------------------------------------------------------
//                                                    CONDITION
//------------------------------------------------------------------------------------------------------------------------

const Condition = {
    App:        null,           // the app in the window slot (null = home)
    Mode:       0,
    Locks:      [false, false],
    Corners:    [0, 0, 0, 0],   // [mm] - per-corner ride height goal
    CornersNow: [0, 0, 0, 0],   // [mm] - eased per-corner height
    Damping:    'Balanced',
    RockUntil:  0,              // [s] - suspension rock test runs while ahead of the clock
    Split:      0.45,           // front torque share 0..1
    Pressures:  [2.1, 2.1, 2.1, 2.1],
    Picked:     0,
    Pitch:      0, Roll: 0,     // [°] - goal pose
    PitchNow:   0, RollNow: 0,  // [°] - eased pose
    Replay:     false,
    Gear:       'P',
    Transfer:   'High',
    Speed:      0,              // [km/h]
    Heading:    42,             // [°]
    Skin:       'solid',
    FanMode:    'near',
    Underbody:  false,
    Bright:     1,
    Accent:     0,
};
let ElapsedNow = 0;

//------------------------------------------------------------------------------------------------------------------------
//                                                    RENDERER AND SCENE
//------------------------------------------------------------------------------------------------------------------------

const Canvas   = Find('Scene');
const Renderer = new THREE.WebGLRenderer({ canvas: Canvas, antialias: true });
Renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
Renderer.setSize(ViewWidth, ViewHeight, false);
Renderer.toneMapping         = THREE.ACESFilmicToneMapping;
Renderer.toneMappingExposure = 1.05;
Renderer.outputColorSpace    = THREE.SRGBColorSpace;

const Scene  = new THREE.Scene();
Scene.background = new THREE.Color('#040309');
Scene.fog        = new THREE.Fog('#040309', 18, 42);
Scene.environment = PanelEnvironment(Renderer, [
    { Colour: '#e2d6ff', Intensity: 2.2, Position: [0, 8, 0],   Size: [10, 6] },
    { Colour: '#b47bff', Intensity: 0.9, Position: [-6, 1.2, 4],  Size: [0.5, 2] },
    { Colour: '#42f5a1', Intensity: 1.6, Position: [6, 2, -4],  Size: [1.2, 6] },
    { Colour: '#ffffff', Intensity: 0.8, Position: [0, 2, -8],  Size: [12, 3] },
], '#07060b');

const Camera = new THREE.PerspectiveCamera(34, ViewWidth / ViewHeight, 0.1, 120);
const Orbit  = new CameraOrbit(Camera, Canvas, { ...HomePreset, RadiusLimits: [6, 20], PitchLimits: [0.02, 1.48] });
Orbit.Drift  = 0.05;

Scene.add(new THREE.HemisphereLight('#cfc2ff', '#06040a', 0.55));
const KeyLight = new THREE.DirectionalLight('#ffffff', 2.2);
KeyLight.position.set(5, 9, 4);
Scene.add(KeyLight);
const FillLight = new THREE.DirectionalLight('#b9a8ff', 1.1);
FillLight.position.set(6, 3, -7);
Scene.add(FillLight);
const RimLight = new THREE.DirectionalLight('#c9a6ff', 0.9);
RimLight.position.set(-7, 4, 2);
Scene.add(RimLight);
Scene.environmentIntensity = 1.5;

//------------------------------------------------------------------------------------------------------------------------
//                                                    TOPOGRAPHIC TERRAIN
//------------------------------------------------------------------------------------------------------------------------

function Lattice(X, Z)
{
    const Hash = (I, J) => { const S = Math.sin(I * 127.1 + J * 311.7) * 43758.5453; return S - Math.floor(S); };
    const I = Math.floor(X), J = Math.floor(Z), Fx = X - I, Fz = Z - J;
    const Ux = Fx * Fx * (3 - 2 * Fx), Uz = Fz * Fz * (3 - 2 * Fz);
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(Hash(I, J), Hash(I + 1, J), Ux), THREE.MathUtils.lerp(Hash(I, J + 1), Hash(I + 1, J + 1), Ux), Uz);
}

function TerrainHeight(X, Z)
{
    let Sum = 0, Amplitude = 1, Frequency = 0.09;
    for (let Octave = 0; Octave < 4; Octave++) { Sum += Lattice(X * Frequency, Z * Frequency) * Amplitude; Amplitude *= 0.5; Frequency *= 2.1; }
    const Pad = THREE.MathUtils.smoothstep(Math.hypot(X * 0.75, Z), 5.5, 14);
    return (Sum - 0.9) * 3.4 * Pad;
}

const TerrainSurface = new THREE.PlaneGeometry(90, 90, 220, 220);
TerrainSurface.rotateX(-Math.PI / 2);
{
    const Position = TerrainSurface.attributes.position;
    for (let Index = 0; Index < Position.count; Index++) Position.setY(Index, TerrainHeight(Position.getX(Index), Position.getZ(Index)));
}

const TerrainUniforms = { Clock: { value: 0 }, Accent: { value: Amethyst.clone() } };
const Terrain = new THREE.Mesh(TerrainSurface, new THREE.ShaderMaterial({
    uniforms: TerrainUniforms,
    vertexShader: /* glsl */`
        varying vec3 WorldPoint;
        void main() { WorldPoint = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(WorldPoint, 1.0); }`,
    fragmentShader: /* glsl */`
        uniform float Clock; uniform vec3 Accent; varying vec3 WorldPoint;
        float Band(float Value, float Width) { float W = max(fwidth(Value) * Width, 1e-4); float F = fract(Value); return 1.0 - smoothstep(0.0, W, min(F, 1.0 - F)); }
        void main() {
            float Radial  = length(WorldPoint.xz);
            float Fade    = 1.0 - smoothstep(8.0, 34.0, Radial);
            float Lifted  = WorldPoint.y + 0.1;
            float Minor   = Band(Lifted * 5.0, 1.2);
            float Major   = Band(Lifted * 1.0, 1.6);
            float Rings   = Band(Radial * 1.0, 1.0) * (1.0 - smoothstep(3.5, 6.0, Radial)) * step(3.2, Radial);
            float Sweep   = fract(Clock * 0.18);
            float Scan    = smoothstep(0.35, 0.0, abs(Radial - Sweep * 26.0)) * (1.0 - Sweep);
            vec3 Colour   = vec3(0.010, 0.012, 0.014);
            Colour += vec3(0.13, 0.11, 0.17) * Minor * Fade;
            Colour += vec3(0.33, 0.29, 0.42) * Major * Fade;
            Colour += vec3(0.12, 0.10, 0.15) * Rings;
            Colour += Accent * Scan * 0.55 * (0.35 + Minor);
            gl_FragColor = vec4(Colour, 1.0);
        }`,
}));
Scene.add(Terrain);

// Soft contact shadow under the car.
function ShadowSprite(Width, Depth, Opacity = 0.8)
{
    const Paint  = document.createElement('canvas');
    Paint.width  = Paint.height = 128;
    const Pen    = Paint.getContext('2d');
    const Fall   = Pen.createRadialGradient(64, 64, 4, 64, 64, 64);
    Fall.addColorStop(0, `rgba(0,0,0,${Opacity})`);
    Fall.addColorStop(1, 'rgba(0,0,0,0)');
    Pen.fillStyle = Fall;
    Pen.fillRect(0, 0, 128, 128);
    const Plane  = new THREE.Mesh(new THREE.PlaneGeometry(Width, Depth), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(Paint), transparent: true, depthWrite: false }));
    Plane.rotation.x = -Math.PI / 2;
    Plane.position.y = 0.01;
    return Plane;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    VEHICLE
//------------------------------------------------------------------------------------------------------------------------

const Finish = DefaultFinish({
    [Family.BodyCoat]: { color: '#4a4f55', roughness: 0.58, metalness: 0.25, clearcoat: 0.3, clearcoatRoughness: 0.35 },
    [Family.Headlight]: { color: '#2a3036', emissive: '#a9c4e0' },
    [Family.Glass]:    { color: '#05070a', roughness: 0.08 },
    [Family.Hub]:      { color: '#a970ff', roughness: 0.3, metalness: 0.7, emissive: '#8a3dff', emissiveIntensity: 0.25 },
    [Family.Trim]:     { color: '#1a1c1f', roughness: 0.6, metalness: 0.3 },
    [Family.Brake]:    { color: '#a970ff', roughness: 0.4, metalness: 0.6 },
});
const Vehicle = await AssembleVehicle({ Finish });
const Carriage = new THREE.Group();                               // receives pitch / roll
Carriage.add(Vehicle.Root);
Scene.add(Carriage);
Carriage.add(ShadowSprite(7.4, 3.6));

// Slope plate: a faint ring under the car that tilts with the carriage so the pose reads against the level terrain.
const SlopePlate = new THREE.Mesh(new THREE.RingGeometry(3.9, 3.96, 128), new THREE.MeshBasicMaterial({ color: '#42f5a1', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
SlopePlate.rotation.x = -Math.PI / 2;
SlopePlate.position.y = 0.04;
SlopePlate.visible = false;
Carriage.add(SlopePlate);
const BaseBodyHeight = Vehicle.BodyMount.position.y;

// Edge wireframe skin (shared rig): technical line drawing over the paint, lit by the wireframe apps or the X-ray switch.
const Edges = MountEdges(Vehicle, { BodyTone: '#42f5a1', WheelTone: '#e8eef3', ShellTone: '#42f5a1', ShellOpacity: 0.07 });

// Axle bars light up when their locker engages.
const AxleBars = [0, 2].map((First) =>
{
    const Left = Vehicle.Wheels[First].Mount, Right = Vehicle.Wheels[First + 1].Mount;
    const Bar  = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, Math.abs(Left.z - Right.z) - 0.3, 18), new THREE.MeshStandardMaterial({ color: '#22252a', roughness: 0.4, metalness: 0.8, emissive: '#000000' }));
    Bar.rotation.x = Math.PI / 2;
    Bar.position.set(Left.x, Left.y, 0);
    Vehicle.Root.add(Bar);
    return Bar;
});

// Exterior lamps (shared rig) plus Contour's own roof light bar; the underbody glow stays a Contour sprite.
const Lamps = MountLamps(Vehicle, { Extras: { RoofBar: true }, Signature: '#eef3ff' });
Lamps.HeadBase = 0.05;
const UnderGlow = ShadowSprite(7.8, 4.2, 1);
UnderGlow.material.color.set('#a970ff');
UnderGlow.material.blending = THREE.AdditiveBlending;
UnderGlow.material.opacity  = 0;
UnderGlow.position.y = 0.02;
Carriage.add(UnderGlow);

//------------------------------------------------------------------------------------------------------------------------
//                                                    PROXIMITY FANS
//------------------------------------------------------------------------------------------------------------------------

const FanBars    = 34;
const FanCorners = [[2.75, -1.0], [2.75, 1.0], [-2.85, -1.0], [-2.85, 1.0]];
const FanTexture = (() =>
{
    const Paint = document.createElement('canvas');
    Paint.width = 256; Paint.height = 4;
    const Pen   = Paint.getContext('2d');
    const Fall  = Pen.createLinearGradient(0, 0, 256, 0);
    Fall.addColorStop(0, 'rgba(190,150,255,0.0)');
    Fall.addColorStop(0.2, 'rgba(169,112,255,0.75)');
    Fall.addColorStop(1, 'rgba(120,60,255,0.0)');
    Pen.fillStyle = Fall;
    Pen.fillRect(0, 0, 256, 4);
    return new THREE.CanvasTexture(Paint);
})();
const FanBlade = new THREE.PlaneGeometry(1, 0.07).translate(0.5, 0, 0).rotateX(-Math.PI / 2);
const Fans     = new THREE.InstancedMesh(FanBlade, new THREE.MeshBasicMaterial({ map: FanTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide }), FanBars * 4);
Fans.visible = false;
Fans.frustumCulled = false;
Carriage.add(Fans);
const QuarterDistance = [1.8, 1.8, 1.8, 1.8];
const Placement = new THREE.Object3D();

function AdvanceFans(Elapsed)
{
    const Wide = Condition.FanMode === 'wide';
    FanCorners.forEach(([X, Side], Quarter) =>
    {
        // 📝 A slow synthetic obstacle per quarter; the fan grows as it closes in (no real sensor data here).
        const Distance = 1.35 + Math.sin(Elapsed * (0.35 + Quarter * 0.11) + Quarter * 1.7) * 0.95;
        QuarterDistance[Quarter] = Distance;
        const Spread  = Wide ? 1.9 : 1.25;
        const Outward = Math.atan2(-Side * 0.7, Math.sign(X));   // [rad] - rotation y maps +X to (cos, −sin)
        for (let Bar = 0; Bar < FanBars; Bar++)
        {
            const Angle   = Outward + (Bar / (FanBars - 1) - 0.5) * Spread;
            const Spike   = 0.55 + 0.45 * Math.abs(Math.sin(Bar * 1.93 + Elapsed * 3.1 + Quarter)) * Lattice(Bar * 0.7, Elapsed * 1.6 + Quarter * 9);
            const Reach   = Math.min(3.2, (1.9 / Distance) * Spike * (Wide ? 1.3 : 1));
            Placement.position.set(X + Math.cos(Angle) * 0.3, 0.03 + Bar * 0.0004, Side * 0.95 - Math.sin(Angle) * 0.3);
            Placement.rotation.set(0, Angle, 0);
            Placement.scale.set(Reach, 1, 1);
            Placement.updateMatrix();
            Fans.setMatrixAt(Quarter * FanBars + Bar, Placement.matrix);
        }
    });
    Fans.instanceMatrix.needsUpdate = true;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    CALLOUTS
//------------------------------------------------------------------------------------------------------------------------

const CalloutLayer = Find('Callouts');
const Callouts     = [];
function PinCallout(Html, ClassName, Anchor, Apps)
{
    const Element = document.createElement('div');
    Element.className = `Callout ${ClassName}`;
    Element.innerHTML = Html;
    CalloutLayer.append(Element);
    const Entry = { Element, Anchor, Apps: new Set(Apps) };
    Callouts.push(Entry);
    return Entry;
}

const LockSvg = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path class="Shackle" d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const LockBadges = AxleBars.map((Bar) => PinCallout(`<div class="LockBadge">${LockSvg}</div>`, 'Lifted', () => Carriage.localToWorld(Bar.position.clone().setY(2.35)), ['Terrain', 'Drivetrain']));

const TyreTags = Vehicle.Wheels.map((Wheel, Index) =>
{
    const Entry = PinCallout(`<div class="TyreTag"><b>2.10</b><small>BAR · ${36 + Index}°C</small></div>`, '', () => Wheel.Steer.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, Wheel.Left ? -1.25 : 1.25)), ['Tyres']);
    Entry.Element.firstChild.addEventListener('click', () => { PickWheel(Index); Launcher.OpenApp('Tyres'); });
    return Entry;
});

const PitchTag = PinCallout('<div class="AngleTag"><small>PITCH</small><span>0°</span></div>', '', () => Vehicle.Body.localToWorld(new THREE.Vector3(3.4, 1.1, 0)), ['Tilt']);
const RollTag  = PinCallout('<div class="AngleTag Cool"><small>ROLL</small><span>0°</span></div>', '', () => Vehicle.Body.localToWorld(new THREE.Vector3(0.2, 1.75, 1.3)), ['Tilt']);
const RangeTags = FanCorners.map(([X, Side], Quarter) => PinCallout('<div class="RangeTag"><b>1.8</b>m</div>', '', () => Carriage.localToWorld(new THREE.Vector3(X + Math.sign(X) * 1.4, 0.1, Side * 2.6)), ['Sensors']));

function PlaceCallouts()
{
    for (const Entry of Callouts)
    {
        const Live = Entry.Apps.has(Condition.App);
        const Spot = ProjectAnchor(Camera, Entry.Anchor(), ViewWidth, ViewHeight);
        Entry.Element.classList.toggle('Hidden', !Live || !Spot.Visible || (Condition.App === 'Sensors' && Condition.FanMode === 'off'));
        Entry.Element.style.left = `${Spot.X}px`;
        Entry.Element.style.top  = `${Spot.Y}px`;
    }
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    TOAST
//------------------------------------------------------------------------------------------------------------------------

let ToastTimer = 0;
function Announce(Html)
{
    const Toast = Find('Toast');
    Toast.innerHTML = Html;
    Toast.classList.add('Show');
    clearTimeout(ToastTimer);
    ToastTimer = setTimeout(() => Toast.classList.remove('Show'), 2600);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    TERRAIN APP (mode dial, locks, ride)
//------------------------------------------------------------------------------------------------------------------------

const Dial = { Centre: [180, 178], Radius: 132, Angle: 160, Velocity: 0, Goal: 160, Dragging: false };
const ModeAngle = (Index) => 160 - Index * 35;                   // [°] - 160° … 20°, left to right
const Polar = (Angle, Radius) => [Dial.Centre[0] + Math.cos(Angle * Math.PI / 180) * Radius, Dial.Centre[1] - Math.sin(Angle * Math.PI / 180) * Radius];

function DrawDial(Face)
{
    const Svg  = (Tag, Attributes) => { const Node = document.createElementNS('http://www.w3.org/2000/svg', Tag); for (const Key in Attributes) Node.setAttribute(Key, Attributes[Key]); return Node; };
    Face.replaceChildren();
    const Defs = Svg('defs', {});
    const Sweep = Svg('linearGradient', { id: 'AmethystSweep', x1: '0', x2: '1', y1: '0', y2: '0' });
    Sweep.append(Svg('stop', { offset: '0', 'stop-color': '#5d2fc2' }), Svg('stop', { offset: '1', 'stop-color': '#c49bff' }));
    Defs.append(Sweep);
    Face.append(Defs);
    for (let Angle = 165; Angle >= 15; Angle -= 5)
    {
        const Major = DriveModes.some((_, Index) => ModeAngle(Index) === Angle);
        const [X1, Y1] = Polar(Angle, Dial.Radius + 14), [X2, Y2] = Polar(Angle, Dial.Radius + (Major ? 26 : 20));
        Face.append(Svg('line', { x1: X1, y1: Y1, x2: X2, y2: Y2, class: `Tick${Major ? ' Major' : ''}` }));
    }
    const [Ax, Ay] = Polar(165, Dial.Radius), [Bx, By] = Polar(15, Dial.Radius);
    Face.append(Svg('path', { d: `M${Ax},${Ay} A${Dial.Radius},${Dial.Radius} 0 0 1 ${Bx},${By}`, class: 'Arc' }));
    Face.append(Svg('path', { class: 'ArcLive', 'data-dial-live': '' }));
    DriveModes.forEach((Mode, Index) =>
    {
        const [X, Y] = Polar(ModeAngle(Index), Dial.Radius + 44);
        const Label = Svg('text', { x: X, y: Y + 4, 'text-anchor': 'middle', class: 'ModeLabel', 'data-mode': Index });
        Label.textContent = Mode.Name;
        Label.addEventListener('click', () => SelectMode(Index));
        Face.append(Label);
    });
    Face.append(Svg('line', { class: 'Needle', 'data-dial-needle': '' }));
    Face.append(Svg('circle', { r: 9, class: 'Knob', 'data-dial-knob': '' }));
}

function PoseDial(Face)
{
    const [Ax, Ay] = Polar(165, Dial.Radius);
    const [Kx, Ky] = Polar(Dial.Angle, Dial.Radius);
    Face.querySelector('[data-dial-live]').setAttribute('d', `M${Ax},${Ay} A${Dial.Radius},${Dial.Radius} 0 0 1 ${Kx},${Ky}`);
    const [Nx, Ny] = Polar(Dial.Angle, Dial.Radius - 34);
    const [Sx, Sy] = Polar(Dial.Angle, Dial.Radius - 70);
    const Needle = Face.querySelector('[data-dial-needle]');
    Needle.setAttribute('x1', Sx); Needle.setAttribute('y1', Sy); Needle.setAttribute('x2', Nx); Needle.setAttribute('y2', Ny);
    const Knob = Face.querySelector('[data-dial-knob]');
    Knob.setAttribute('cx', Kx); Knob.setAttribute('cy', Ky);
}

// 📝 Spring-damped needle (slight overshoot) for the detent feel.
function AdvanceDial(Delta)
{
    if (Dial.Dragging) return;
    const Stiffness = 170, Damping = 15;
    Dial.Velocity += ((Dial.Goal - Dial.Angle) * Stiffness - Dial.Velocity * Damping) * Delta;
    Dial.Angle    += Dial.Velocity * Delta;
    if (TerrainBody) PoseDial(TerrainBody.Face);
}

// Sliding segment indicator shared by the Contour segmented controls.
function SlideSegment(Group, Button)
{
    const Marker = Group.querySelector(':scope > i');
    Group.querySelectorAll('button').forEach((Each) => Each.classList.toggle('On', Each === Button));
    if (!Marker || !Button) return;
    Marker.style.width     = `${Button.offsetWidth}px`;
    Marker.style.transform = `translateX(${Button.offsetLeft - 3}px)`;
}

const RideSteps = [-50, 0, 80];                                // [mm] - the terrain app's three ride presets
let TerrainBody = null;
function TerrainApp()
{
    const El = Element(`<section class="Panel">
        <h2>Drive mode</h2>
        <p class="Lead" data-lead>Balanced throttle, open differentials.</p>
        <div class="ModeDial" data-dial>
            <svg viewBox="0 0 360 210" data-face></svg>
            <div class="DialHub"><b data-name>Trail</b><small data-index>01 / 05</small></div>
        </div>
        <div class="MeterList" data-meters></div>
        <h3>Axle locks</h3>
        <div class="LockPair">
            <button class="LockTile" data-lock="Front" data-ripple>${LockSvg}<span>Front</span><small>Open</small></button>
            <button class="LockTile" data-lock="Rear" data-ripple>${LockSvg}<span>Rear</span><small>Open</small></button>
        </div>
        <h3>Ride height</h3>
        <div class="Segmented Wide" data-ride><button data-mm="-50">Crawl −50</button><button data-mm="0" class="On">Normal</button><button data-mm="80">Lift +80</button><i></i></div>
    </section>`);

    const Face = El.querySelector('[data-face]');
    DrawDial(Face);
    PoseDial(Face);
    const Body = {
        El, Face,
        Name:   El.querySelector('[data-name]'),
        Index:  El.querySelector('[data-index]'),
        Lead:   El.querySelector('[data-lead]'),
        Meters: El.querySelector('[data-meters]'),
        RideGroup: El.querySelector('[data-ride]'),
        LockTiles: [El.querySelector('[data-lock="Front"]'), El.querySelector('[data-lock="Rear"]')],
        Sync()
        {
            const Mean = Condition.Corners.reduce((Sum, Mm) => Sum + Mm, 0) / 4;
            const Nearest = RideSteps.reduce((Best, Step) => Math.abs(Step - Mean) < Math.abs(Best - Mean) ? Step : Best, RideSteps[0]);
            SlideSegment(this.RideGroup, this.RideGroup.querySelector(`[data-mm="${Nearest}"]`));
        },
    };

    // Dial drag: pointer steering with detent snap on release.
    const Host = El.querySelector('[data-dial]');
    const AngleAt = (Event) =>
    {
        const Box = Host.getBoundingClientRect(), Scale = Box.width / 360;
        const X = (Event.clientX - Box.left) / Scale - Dial.Centre[0], Y = Dial.Centre[1] - (Event.clientY - Box.top) / Scale;
        return THREE.MathUtils.clamp(Math.atan2(Math.max(Y, -20), X) * 180 / Math.PI, 20, 160);
    };
    Host.addEventListener('pointerdown', (Press) =>
    {
        if (Press.target.classList.contains('ModeLabel')) return;
        Dial.Dragging = true;
        Host.setPointerCapture(Press.pointerId);
        Dial.Angle = AngleAt(Press);
        PoseDial(Face);
    });
    Host.addEventListener('pointermove', (MotionEvent) => { if (Dial.Dragging) { Dial.Angle = AngleAt(MotionEvent); PoseDial(Face); } });
    Host.addEventListener('pointerup', () =>
    {
        if (!Dial.Dragging) return;
        Dial.Dragging = false;
        Dial.Velocity = 0;
        SelectMode(Math.round((160 - Dial.Angle) / 35));
    });

    Body.LockTiles.forEach((Tile, Axle) => Tile.addEventListener('click', () => SetLock(Axle, !Condition.Locks[Axle])));
    Body.RideGroup.addEventListener('click', (Press) =>
    {
        const Button = Press.target.closest('button');
        if (!Button) return;
        const Mm = Number(Button.dataset.mm);
        Condition.Corners = [Mm, Mm, Mm, Mm];
        Body.Sync();
        Announce(`Ride height <b>${Mm > 0 ? 'lift +80 mm' : Mm < 0 ? 'crawl −50 mm' : 'normal'}</b>`);
        RefreshStripNote();
    });
    return Body;
}

function SelectMode(Index, Quiet = false)
{
    const Mode = DriveModes[Index];
    Condition.Mode = Index;
    Dial.Goal = ModeAngle(Index);
    TerrainBody.Face.querySelectorAll('.ModeLabel').forEach((Label) => Label.classList.toggle('On', +Label.dataset.mode === Index));
    TerrainBody.Name.style.opacity = 0;
    setTimeout(() => { TerrainBody.Name.textContent = Mode.Name; TerrainBody.Name.style.opacity = 1; }, 160);
    TerrainBody.Index.textContent = `0${Index + 1} / 05`;
    TerrainBody.Lead.textContent  = Mode.Lead;
    TerrainBody.Meters.innerHTML  = [['Throttle map', Mode.Throttle], ['Traction', Mode.Traction], ['Stability', Mode.Stability], ['Crawl control', Mode.Crawl]]
        .map(([Label, Value]) => `<div class="Meter"><span>${Label}</span><div class="Bar"><i style="width:0%" data-fill="${Value}"></i></div><b>${Value}</b></div>`).join('');
    requestAnimationFrame(() => TerrainBody.Meters.querySelectorAll('.Bar i').forEach((Fill) => { Fill.style.width = `${Fill.dataset.fill}%`; }));
    Mode.Locks.forEach((Locked, Axle) => SetLock(Axle, Locked, true));
    SetRide(Mode.Ride, true);
    SetTransfer(Mode.Transfer, true);
    AirTo(Mode.Pressure, true);
    EaseColour(TerrainUniforms.Accent.value, Index === 4 ? Verdant : new THREE.Color(AccentTones[Condition.Accent].A), 500);
    RefreshStripNote();
    RefreshModeWidget();
    if (!Quiet) Announce(`<b>${Mode.Name}</b> · ${Mode.Locks.filter(Boolean).length} lock${Mode.Locks.filter(Boolean).length === 1 ? '' : 's'} · ${Mode.Pressure.toFixed(1)} bar · ${Mode.Transfer === 'Low' ? '4L' : '4H'}`);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    LOCKS, RIDE, TRANSFER
//------------------------------------------------------------------------------------------------------------------------

function SetLock(Axle, Locked, Quiet = false)
{
    Condition.Locks[Axle] = Locked;
    const Tile = TerrainBody.LockTiles[Axle];
    Tile.classList.toggle('On', Locked);
    Tile.querySelector('small').textContent = Locked ? 'Locked' : 'Open';
    LockBadges[Axle].Element.firstChild.classList.toggle('Locked', Locked);
    EaseColour(AxleBars[Axle].material.emissive, Locked ? '#9a5cff' : '#000000', 360);
    Bodies.get('Drivetrain')?.Sync?.();
    if (!Quiet) { Announce(`${Axle ? 'Rear' : 'Front'} axle <b>${Locked ? 'locked' : 'open'}</b>`); RefreshStripNote(); RefreshModeWidget(); }
}

function SetRide(Offset, Quiet = false)
{
    Condition.Corners = [Offset * 1000, Offset * 1000, Offset * 1000, Offset * 1000];
    TerrainBody.Sync();
    Bodies.get('Suspension')?.Sync?.();
    if (!Quiet) Announce(`Ride height <b>${Offset > 0 ? 'lift +80 mm' : Offset < 0 ? 'crawl −50 mm' : 'normal'}</b>`);
}

function SetTransfer(Range, Quiet = false)
{
    Condition.Transfer = Range;
    const Switch = Find('TransferSwitch');
    Switch.classList.toggle('Low', Range === 'Low');
    Switch.children[0].classList.toggle('On', Range === 'High');
    Switch.children[1].classList.toggle('On', Range === 'Low');
    if (VehicleBody) VehicleBody.TransferText.textContent = Range === 'Low' ? '4L · locked centre' : '4H · auto';
    Bodies.get('Drivetrain')?.Sync?.();
    if (!Quiet) { Announce(`Transfer case <b>${Range === 'Low' ? '4L' : '4H'}</b>`); RefreshStripNote(); }
}
Find('TransferSwitch').addEventListener('click', () => SetTransfer(Condition.Transfer === 'Low' ? 'High' : 'Low'));

function RefreshStripNote()
{
    const Locks = Condition.Locks[0] && Condition.Locks[1] ? 'both locked' : Condition.Locks[1] ? 'rear locked' : Condition.Locks[0] ? 'front locked' : 'open diffs';
    const Mean  = Condition.Pressures.reduce((Sum, Value) => Sum + Value, 0) / 4;
    Find('StripNote').textContent = `${DriveModes[Condition.Mode].Name} · ${Locks} · ${Mean.toFixed(1)} bar`;
}

// Driven-axle glow for the drivetrain wireframe: the loaded axle burns brighter.
function ApplySplitGlow()
{
    Edges.GlowAxles(0.35 + Condition.Split * 1.3, 0.35 + (1 - Condition.Split) * 1.3);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    TYRES
//------------------------------------------------------------------------------------------------------------------------

function RefreshTyres()
{
    Condition.Pressures.forEach((Pressure, Index) =>
    {
        const Tag = TyreTags[Index].Element.firstChild;
        Tag.classList.toggle('Low', Pressure < 1.75);
        Tag.classList.toggle('Picked', Index === Condition.Picked);
        RollNumber(Tag.querySelector('b'), Pressure, { Format: (Figure) => Figure.toFixed(2) });
    });
    RefreshStripNote();
    RefreshTyreWidget();
}

function PickWheel(Index)
{
    Condition.Picked = Index;
    RefreshTyres();
    Bodies.get('Tyres')?.Sync?.();
}

function AirTo(Pressure, Quiet = false)
{
    Condition.Pressures = Condition.Pressures.map(() => Pressure);
    RefreshTyres();
    Bodies.get('Tyres')?.Sync?.();
    if (!Quiet) Announce(`All tyres to <b>${Pressure.toFixed(1)} bar</b>`);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    TILT APP
//------------------------------------------------------------------------------------------------------------------------

const TiltLimit = 30;                                              // [°] - pad edge
function SetPose(Pitch, Roll)
{
    Condition.Pitch = THREE.MathUtils.clamp(Pitch, -TiltLimit, TiltLimit);
    Condition.Roll  = THREE.MathUtils.clamp(Roll, -TiltLimit, TiltLimit);
}

let TiltBody = null;
function TiltApp()
{
    const El = Element(`<section class="Panel">
        <h2>Articulation</h2>
        <p class="Lead">Drag the puck to pose the body on a slope.</p>
        <div class="TiltPad" data-pad>
            <svg viewBox="0 0 300 300"><circle cx="150" cy="150" r="140"/><circle cx="150" cy="150" r="93"/><circle cx="150" cy="150" r="46"/><path d="M150 4v292M4 150h292"/></svg>
            <i class="Puck" data-puck></i>
        </div>
        <div class="TiltReadout">
            <div><small>Pitch</small><b><span data-pitch>0</span>°</b><div class="Warn" data-pitchwarn></div></div>
            <div><small>Roll</small><b><span data-roll>0</span>°</b><div class="Warn" data-rollwarn></div></div>
        </div>
        <div class="ActionRow">
            <button class="Action" data-replay data-ripple>Replay trail</button>
            <button class="Action Ghost" data-level data-ripple>Level out</button>
        </div>
    </section>`);
    const Body = {
        El,
        Puck:      El.querySelector('[data-puck]'),
        PitchText: El.querySelector('[data-pitch]'),
        RollText:  El.querySelector('[data-roll]'),
        PitchWarn: El.querySelector('[data-pitchwarn]'),
        RollWarn:  El.querySelector('[data-rollwarn]'),
        ReplayKey: El.querySelector('[data-replay]'),
        RefreshReplay()
        {
            this.ReplayKey.classList.toggle('Running', Condition.Replay);
            this.ReplayKey.textContent = Condition.Replay ? 'Stop replay' : 'Replay trail';
        },
    };

    const Pad = El.querySelector('[data-pad]');
    let Active = false;
    const Move = (Event) =>
    {
        const Box = Pad.getBoundingClientRect(), Scale = Box.width / 300;
        let X = (Event.clientX - Box.left) / Scale - 150, Y = (Event.clientY - Box.top) / Scale - 150;
        const Reach = Math.hypot(X, Y);
        if (Reach > 140) { X *= 140 / Reach; Y *= 140 / Reach; }
        SetPose(-Y / 140 * TiltLimit, X / 140 * TiltLimit);
    };
    Pad.addEventListener('pointerdown', (Press) => { Active = true; Condition.Replay = false; Body.RefreshReplay(); Pad.classList.add('Dragging'); Pad.setPointerCapture(Press.pointerId); Move(Press); });
    Pad.addEventListener('pointermove', (MotionEvent) => { if (Active) Move(MotionEvent); });
    Pad.addEventListener('pointerup', () => { Active = false; Pad.classList.remove('Dragging'); });
    Body.ReplayKey.addEventListener('click', () => { Condition.Replay = !Condition.Replay; if (!Condition.Replay) SetPose(0, 0); Body.RefreshReplay(); });
    El.querySelector('[data-level]').addEventListener('click', () => { Condition.Replay = false; Body.RefreshReplay(); SetPose(0, 0); });
    return Body;
}

function RefreshPose()
{
    const Pitch = Condition.PitchNow, Roll = Condition.RollNow;
    if (TiltBody)
    {
        TiltBody.Puck.style.transform = `translate(${Roll / TiltLimit * 140}px, ${-Pitch / TiltLimit * 140}px)`;
        TiltBody.PitchText.textContent = Pitch.toFixed(0);
        TiltBody.RollText.textContent  = Roll.toFixed(0);
        TiltBody.PitchWarn.style.setProperty('--Fill', `${Math.min(100, Math.abs(Pitch) / TiltLimit * 100)}%`);
        TiltBody.RollWarn.style.setProperty('--Fill', `${Math.min(100, Math.abs(Roll) / TiltLimit * 100)}%`);
    }
    PitchTag.Element.querySelector('span').textContent = `${Math.abs(Pitch).toFixed(0)}°`;
    RollTag.Element.querySelector('span').textContent  = `${Math.abs(Roll).toFixed(0)}°`;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    SENSORS APP
//------------------------------------------------------------------------------------------------------------------------

let SensorsBody = null;
function SensorsApp()
{
    const El = Element(`<section class="Panel">
        <h2>Proximity</h2>
        <p class="Lead">Fans pulse with the nearest return in each quarter.</p>
        <div class="QuarterGrid" data-quarters></div>
        <h3>Fans</h3>
        <div class="Segmented Wide" data-fanmode><button data-fan="off">Off</button><button data-fan="near" class="On">Near</button><button data-fan="wide">Wide</button><i></i></div>
    </section>`);
    const Grid = El.querySelector('[data-quarters]');
    Grid.innerHTML = WheelNames.map((Name, Index) =>
        `<div class="Quarter" data-quarter="${Index}"><small>${Name}</small><b>1.8 m</b><div class="Ticks">${'<i></i>'.repeat(8)}</div></div>`).join('');
    const Body = {
        El,
        Cells: [...Grid.querySelectorAll('.Quarter')],
        FanGroup: El.querySelector('[data-fanmode]'),
        Sync() { SlideSegment(this.FanGroup, this.FanGroup.querySelector(`[data-fan="${Condition.FanMode}"]`)); },
    };
    Body.FanGroup.addEventListener('click', (Press) =>
    {
        const Button = Press.target.closest('button');
        if (!Button) return;
        Condition.FanMode = Button.dataset.fan;
        SlideSegment(Body.FanGroup, Button);
        Fans.visible = Condition.App === 'Sensors' && Condition.FanMode !== 'off';
    });
    return Body;
}

function RefreshQuarters()
{
    if (!SensorsBody) return;
    QuarterDistance.forEach((Distance, Index) =>
    {
        const Cell = SensorsBody.Cells[Index];
        const Off  = Condition.FanMode === 'off';
        Cell.querySelector('b').textContent = Off ? '—' : `${Distance.toFixed(1)} m`;
        const Lit = Off ? 0 : Math.round(THREE.MathUtils.clamp((2.6 - Distance) / 2.2, 0, 1) * 8);
        Cell.querySelectorAll('.Ticks i').forEach((Tick, Slot) => Tick.classList.toggle('Lit', Slot < Lit));
        RangeTags[Index].Element.firstChild.innerHTML = `<b>${Distance.toFixed(1)}</b>m`;
    });
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    LIGHTS APP
//------------------------------------------------------------------------------------------------------------------------

const LampNotes = { Off: 'Daytime lamps only', Auto: 'Auto · dips for traffic', Parking: 'Parking lamps', Low: 'Low beam · 62 m reach', High: 'High beam · 180 m reach' };
let LampPanel = null, LightsBody = null;

function LightsApp()
{
    const El = Element(`<section class="Panel">
        <h2>Lights</h2>
        <p class="Lead">Trail lamps · tap a lamp, watch it on the truck.</p>
        <div class="BeamDial">
            <button data-beam="Off"><span data-glyph="Drl"></span><small>Off</small></button>
            <button data-beam="Auto"><span data-glyph="Auto"></span><small>Auto</small></button>
            <button data-beam="Parking"><span data-glyph="Parking"></span><small>Park</small></button>
            <button data-beam="Low"><span data-glyph="Low"></span><small>Low</small></button>
            <button data-beam="High"><span data-glyph="High"></span><small>High</small></button>
        </div>
        <div class="LampMap" data-lampmap>
            <svg viewBox="0 0 368 120">
                <path class="Hull" d="M58 26h220l42 14v40l-42 14H58l-26-12V38Z"/>
                <path class="Hull Cab" d="M140 34h110l20 26-20 26H140l-14-26Z"/>
                <g class="Spots">
                    <circle data-spot="Low" cx="318" cy="42" r="5"/><circle data-spot="Low" cx="318" cy="78" r="5"/>
                    <circle data-spot="FogFront" cx="322" cy="32" r="3.5"/><circle data-spot="FogFront" cx="322" cy="88" r="3.5"/>
                    <rect data-spot="RoofBar" x="236" y="38" width="6" height="44" rx="2"/>
                    <circle data-spot="Tail" cx="34" cy="42" r="5"/><circle data-spot="Tail" cx="34" cy="78" r="5"/>
                    <circle data-spot="FogRear" cx="30" cy="52" r="3.2"/><circle data-spot="Reverse" cx="30" cy="68" r="3.2"/>
                    <circle data-spot="Left" cx="300" cy="22" r="3.4"/><circle data-spot="Left" cx="60" cy="22" r="3.4"/>
                    <circle data-spot="Right" cx="300" cy="98" r="3.4"/><circle data-spot="Right" cx="60" cy="98" r="3.4"/>
                    <rect data-spot="Underbody" x="80" y="56" width="180" height="8" rx="4"/>
                </g>
            </svg>
            <div class="MapNote" data-lampnote>Low beam · 62 m reach</div>
        </div>
        <div class="LampGrid">
            <button class="LampTile" data-lamp="FogFront" data-ripple><span data-glyph="FogFront"></span><b>Front fog</b><small>Wide, low cut</small></button>
            <button class="LampTile" data-lamp="FogRear" data-ripple><span data-glyph="FogRear"></span><b>Rear fog</b><small>High-intensity red</small></button>
            <button class="LampTile" data-lamp="AutoHigh" data-ripple><span data-glyph="Auto"></span><b>Auto high</b><small>Dips for traffic</small></button>
            <button class="LampTile" data-lamp="RoofBar" data-ripple><span data-glyph="RoofBar"></span><b>Roof light bar</b><small>8 × LED · 310 m</small></button>
            <button class="LampTile" data-lamp="Underbody" data-ripple><span data-glyph="Underbody"></span><b>Underbody</b><small>Spotter glow</small></button>
            <button class="LampTile Hazard" data-signal="Hazard" data-ripple><span data-glyph="Hazard"></span><b>Hazard</b><small>All four corners</small></button>
        </div>
        <div class="SignalPair">
            <button data-signal="Left" data-ripple><span data-glyph="Left"></span>Left</button>
            <span class="SignalHint">Indicators</span>
            <button data-signal="Right" data-ripple>Right<span data-glyph="Right"></span></button>
        </div>
    </section>`);
    const Body = {
        El,
        Map:  El.querySelector('[data-lampmap]'),
        Note: El.querySelector('[data-lampnote]'),
    };
    LampPanel = BindLampControls(El, Lamps, {
        Custom: { Underbody: { Get: () => Condition.Underbody, Set: (On) => { Condition.Underbody = On; } } },
        OnChange: (Button) =>
        {
            const Name = Button.querySelector('b')?.textContent || Button.textContent.trim();
            if (Button.dataset.beam) Announce(`Headlamps <b>${LampNotes[Button.dataset.beam]}</b>`);
            else Announce(`${Name} <b>${Button.classList.contains('On') ? 'on' : 'off'}</b>`);
        },
    });
    return Body;
}

function RefreshLampMap()
{
    if (!LightsBody) return;
    const Beams = Lamps.Beams(), State = Lamps.State;
    const Live = {
        Low: Beams.Low || Beams.Parking, FogFront: State.FogFront, RoofBar: State.RoofBar, Tail: Beams.Parking || Motion.Brake > 0.1,
        FogRear: State.FogRear, Reverse: Motion.Selector === 'R', Underbody: Condition.Underbody,
        Left: (State.Signal === 'Left' || State.Signal === 'Hazard') && Lamps.Blink, Right: (State.Signal === 'Right' || State.Signal === 'Hazard') && Lamps.Blink,
    };
    LightsBody.Map.querySelectorAll('[data-spot]').forEach((Spot) => Spot.classList.toggle('Lit', !!Live[Spot.dataset.spot]));
    const Note = Beams.High ? (State.Beam === 'High' ? LampNotes.High : 'Auto high · 180 m reach') : Lamps.Oncoming && State.AutoHigh ? 'Dipped · oncoming traffic' : LampNotes[State.Beam];
    if (LightsBody.Note.textContent !== Note) LightsBody.Note.textContent = Note;
}

function SetLamps(Patch) { Lamps.Set(Patch); LampPanel.Refresh(); }
BindLampControls(Find('TelltaleRow'), Lamps);

//------------------------------------------------------------------------------------------------------------------------
//                                                    VEHICLE APP
//------------------------------------------------------------------------------------------------------------------------

let VehicleBody = null;
function VehicleApp()
{
    const El = Element(`<section class="Panel">
        <h2>Vehicle</h2>
        <p class="Lead">ControlVehicle · trail build · basalt matte.</p>
        <div class="RangeArc"><svg viewBox="0 0 220 120"><path class="ArcTrack" d="M20 110a90 90 0 0 1 180 0"/><path class="ArcFill" data-rangefill d="M20 110a90 90 0 0 1 180 0"/></svg><div><b>486</b><small>km range</small></div></div>
        <div class="FactRows">
            <span>Transfer case</span><b data-transfer>4H · auto</b>
            <span>Odometer</span><b>12 408 km</b>
            <span>Mass</span><b>2 100 kg</b>
            <span>Peak torque</span><b>620 N·m</b>
        </div>
        <p class="Moved">Lamps live in the <button class="LinkButton" data-goto>Lights</button> app.</p>
    </section>`);
    const Body = { El, TransferText: El.querySelector('[data-transfer]') };
    El.querySelector('[data-goto]').addEventListener('click', () => Launcher.OpenApp('Lights'));
    requestAnimationFrame(() => { El.querySelector('[data-rangefill]').style.strokeDasharray = `${0.72 * 283} 400`; });
    return Body;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    SHARED APP CONTEXTS
//------------------------------------------------------------------------------------------------------------------------

const TravelOf = (Index) =>
{
    const Front = Index < 2 ? 1 : -1, Left = Index % 2 === 0 ? 1 : -1;
    let Level = 0.5 - Condition.PitchNow / 70 * Front + Condition.RollNow / 70 * Left;
    if (Condition.RockUntil > ElapsedNow) Level += Math.sin(ElapsedNow * 9 + Index * 1.7) * 0.22;
    return Level;
};

const SuspensionCtx = {
    CornerNames: WheelNames,
    Range: [-80, 120],
    Corner: (Index) => Math.round(Condition.Corners[Index]),
    AdjustCorner: (Index, Mm) => { Condition.Corners[Index] = Mm; TerrainBody.Sync(); RefreshModeWidget(); },
    DampingNames: ['Soft', 'Balanced', 'Firm'],
    Damping: () => Condition.Damping,
    ChooseDamping: (Name) => { Condition.Damping = Name; Announce(`Damping <b>${Name.toLowerCase()}</b>`); },
    LevelAll: () => { Condition.Corners = [0, 0, 0, 0]; TerrainBody.Sync(); RefreshModeWidget(); Announce('Ride height <b>levelled</b>'); },
    Rock: () => { Condition.RockUntil = ElapsedNow + 3.2; Announce('Rock test · <b>3 s</b>'); },
    Travel: TravelOf,
};

const DrivetrainCtx = {
    Split: () => Condition.Split,
    Balance: (Share) => { Condition.Split = Share; if (Condition.App === 'Drivetrain') ApplySplitGlow(); },
    Axles: [
        { Name: 'Front axle', Sub: 'Electronic locker', Locked: () => Condition.Locks[0], Lock: (On) => SetLock(0, On) },
        { Name: 'Rear axle',  Sub: 'Electronic locker', Locked: () => Condition.Locks[1], Lock: (On) => SetLock(1, On) },
    ],
    RangeNames: ['4H', '4L'],
    Range: () => Condition.Transfer === 'Low' ? '4L' : '4H',
    ChooseRange: (Name) => SetTransfer(Name === '4L' ? 'Low' : 'High'),
    Note: 'Locks override the torque split; 4L gears everything down 2.7 × for crawling.',
};

const PowertrainCtx = {
    Train,
    StyleNames: Object.keys(DriveStyles),
    Style: () => Train.Style,
    ChooseStyle: (Name) => { Train.SetStyle(Name); Announce(`Drive style <b>${Name}</b>`); },
    Demo: (On) => { Train.Demo = On; if (On) Announce('Demo drive · <b>launch, bends, cruise, stop</b>'); },
    Demoing: () => Train.Demo,
};

const NavigateCtx = {
    Speed: () => Condition.Speed,
    Heading: () => Condition.Heading,
    Announce,
    Legs: [
        { Turn: 'straight',    Road: 'R511 towards Hartebeespoort', Km: 2.4 },
        { Turn: 'right',       Road: 'Pelindaba Road',              Km: 5.1 },
        { Turn: 'sharp_left',  Road: 'Lakeside trail',              Km: 1.2 },
        { Turn: 'left',        Road: 'Pier approach',               Km: 0.4 },
    ],
};

const TyresCtx = {
    WheelNames,
    Pressure: (Index) => Condition.Pressures[Index],
    Inflate: (Index, Bar) => { Condition.Pressures[Index] = Bar; RefreshTyres(); },
    Presets: [['Air down · sand', 1.2], ['Road pressure', 2.1]],
    Range: [0.8, 3.0],
    Picked: () => Condition.Picked,
    Pick: (Index) => { Condition.Picked = Index; RefreshTyres(); },
};

const Cabin = { Temps: [21, 21.5], Fan: 3, Ac: true, Recirc: false };
const ClimateCtx = {
    ZoneNames: ['Driver', 'Passenger'],
    Temp: (Zone) => Cabin.Temps[Zone],
    AdjustTemp: (Zone, Celsius) => { Cabin.Temps[Zone] = THREE.MathUtils.clamp(Math.round(Celsius * 2) / 2, 16, 28); },
    Fan: () => Cabin.Fan,
    AdjustFan: (Speed) => { Cabin.Fan = Speed; },
    Ac: () => Cabin.Ac,
    EnableAc: (On) => { Cabin.Ac = On; },
    Recirc: () => Cabin.Recirc,
    EnableRecirc: (On) => { Cabin.Recirc = On; },
    Announce,
};

const MediaCtx = {
    Announce,
    Tracks: [
        { Title: 'Dust Devil',       Artist: 'Khru Ranger',     Album: 'Con Todo El Desierto', Length: 254, Hue: 268 },
        { Title: 'Basalt Run',       Artist: 'The Overlanders', Album: 'Corrugations',         Length: 197, Hue: 158 },
        { Title: 'Night Water',      Artist: 'Ama Qamata',      Album: 'Highveld',             Length: 226, Hue: 205 },
        { Title: 'Low Range Lullaby', Artist: 'Voortrekker',    Album: 'Escarpment',           Length: 288, Hue: 24  },
    ],
};

const AccentTones = [
    { Name: 'Amethyst', A: '#a970ff', B: '#5d2fc2' },
    { Name: 'Verdant',  A: '#42f5a1', B: '#0e7a4e' },
    { Name: 'Ember',    A: '#ffb04a', B: '#b35c00' },
    { Name: 'Glacier',  A: '#6f9bff', B: '#2b4fc9' },
];
const HexTriplet = (Hex) => { const Value = parseInt(Hex.slice(1), 16); return `${Value >> 16 & 255}, ${Value >> 8 & 255}, ${Value & 255}`; };

const SettingsCtx = {
    Brightness: () => Condition.Bright,
    AdjustBrightness: (Level) => { Condition.Bright = Level; Display.style.filter = `brightness(${(0.35 + Level * 0.9).toFixed(3)})`; },
    Accents: AccentTones,
    Accent: () => Condition.Accent,
    PickAccent: (Index) =>
    {
        Condition.Accent = Index;
        const Tone = AccentTones[Index];
        Display.style.setProperty('--Amethyst', Tone.A);
        Display.style.setProperty('--AmethystDeep', Tone.B);
        Display.style.setProperty('--AccentRGB', HexTriplet(Tone.A));
        if (Condition.Mode !== 4) EaseColour(TerrainUniforms.Accent.value, new THREE.Color(Tone.A), 500);
        const Stops = TerrainBody.Face.querySelectorAll('#AmethystSweep stop');
        if (Stops.length === 2) { Stops[0].setAttribute('stop-color', Tone.B); Stops[1].setAttribute('stop-color', Tone.A); }
        Announce(`Accent <b>${Tone.Name}</b>`);
    },
    Rows: [['Model', 'ControlVehicle · trail build'], ['Paint', 'Basalt matte'], ['Odometer', '12 408 km'], ['Peak torque', '620 N·m'], ['Mass', '2 100 kg'], ['Software', 'Contour 0.93']],
};

//------------------------------------------------------------------------------------------------------------------------
//                                                    HOME WIDGETS
//------------------------------------------------------------------------------------------------------------------------

let ClockWidgetEls, ModeWidgetEls, TyreWidgetEls;
function ClockWidget()
{
    const El = Element(`<button class="CWidget WClock" data-ripple>
        <b data-clock>07:50</b>
        <span data-date>—</span>
        <small><i data-heading>NE 042°</i> · <i>1 147 m</i> · Magaliesberg</small>
    </button>`);
    El.addEventListener('click', () => Launcher.OpenApp('Navigate'));
    ClockWidgetEls = { Clock: El.querySelector('[data-clock]'), Date: El.querySelector('[data-date]'), Heading: El.querySelector('[data-heading]') };
    return El;
}
function ModeWidget()
{
    const El = Element(`<button class="CWidget WMode" data-ripple>
        <small>Terrain response</small>
        <b data-mode>Trail</b>
        <span data-sub>open diffs · 4H · level</span>
    </button>`);
    El.addEventListener('click', () => Launcher.OpenApp('Terrain'));
    ModeWidgetEls = { Mode: El.querySelector('[data-mode]'), Sub: El.querySelector('[data-sub]') };
    return El;
}
function TyreWidget()
{
    const El = Element(`<button class="CWidget WTyres" data-ripple>
        <small>Tyres · bar</small>
        <div class="WMini"><b>2.10</b><b>2.10</b><b>2.10</b><b>2.10</b></div>
        <span data-note>All in range</span>
    </button>`);
    El.addEventListener('click', () => Launcher.OpenApp('Tyres'));
    TyreWidgetEls = { Cells: [...El.querySelectorAll('.WMini b')], Note: El.querySelector('[data-note]') };
    return El;
}

const Compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const HeadingText = () => `${Compass[Math.round((((Condition.Heading % 360) + 360) % 360) / 45) % 8]} ${String(Math.round(((Condition.Heading % 360) + 360) % 360)).padStart(3, '0')}°`;

function RefreshClockWidget()
{
    const Now = new Date();
    ClockWidgetEls.Clock.textContent = ClockText(Now);
    ClockWidgetEls.Date.textContent  = Now.toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' });
    ClockWidgetEls.Heading.textContent = HeadingText();
}
function RefreshModeWidget()
{
    ModeWidgetEls.Mode.textContent = DriveModes[Condition.Mode].Name;
    const Locks = Condition.Locks[0] && Condition.Locks[1] ? 'both locked' : Condition.Locks[1] ? 'rear locked' : Condition.Locks[0] ? 'front locked' : 'open diffs';
    const Mean  = Condition.Corners.reduce((Sum, Mm) => Sum + Mm, 0) / 4;
    ModeWidgetEls.Sub.textContent  = `${Locks} · ${Condition.Transfer === 'Low' ? '4L' : '4H'} · ${Mean > 0 ? '+' : ''}${Math.round(Mean)} mm`;
}
function RefreshTyreWidget()
{
    Condition.Pressures.forEach((Bar, Index) =>
    {
        TyreWidgetEls.Cells[Index].textContent = Bar.toFixed(2);
        TyreWidgetEls.Cells[Index].classList.toggle('Low', Bar < 1.75);
    });
    const Low = Condition.Pressures.filter((Bar) => Bar < 1.75).length;
    TyreWidgetEls.Note.textContent = Low ? `${Low} tyre${Low === 1 ? '' : 's'} low` : 'All in range';
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    LAUNCHER
//------------------------------------------------------------------------------------------------------------------------

const Apps = [
    { Id: 'Terrain',    Name: 'Terrain',    Glyph: 'Terrain',    Tint: ['#a970ff', '#5d2fc2'], Blurb: 'Drive modes, axle locks and ride height',  Mount: TerrainApp },
    { Id: 'Suspension', Name: 'Suspension', Glyph: 'Suspension', Tint: ['#42f5a1', '#0e7a4e'], Blurb: 'Per-corner height, damping and travel',  Mount: () => SuspensionApp(SuspensionCtx) },
    { Id: 'Drivetrain', Name: 'Drivetrain', Glyph: 'Drivetrain', Tint: ['#6f9bff', '#2b4fc9'], Blurb: 'Torque split, lockers and range',          Mount: () => DrivetrainApp(DrivetrainCtx) },
    { Id: 'Powertrain', Name: 'Powertrain', Glyph: 'Powertrain', Tint: ['#ff8a5c', '#a33d14'], Blurb: 'Engine, gearbox and demo drive',           Mount: () => PowertrainApp(PowertrainCtx) },
    { Id: 'Navigate',   Name: 'Navigate',   Glyph: 'Navigate',   Tint: ['#4ad8ff', '#1666a3'], Blurb: 'Guidance to Lakeside Pier',                Mount: () => NavigateApp(NavigateCtx) },
    { Id: 'Tyres',      Name: 'Tyres',      Glyph: 'Tyres',      Tint: ['#c6f24e', '#5c7a12'], Blurb: 'Pressures and presets',                    Mount: () => TyresApp(TyresCtx) },
    { Id: 'Tilt',       Name: 'Tilt',       Glyph: 'Tilt',       Tint: ['#c084fc', '#6d28a8'], Blurb: 'Pitch and roll pose pad',                  Mount: TiltApp },
    { Id: 'Sensors',    Name: 'Sensors',    Glyph: 'Sensors',    Tint: ['#f472b6', '#9d2164'], Blurb: 'Proximity fans per quarter',               Mount: SensorsApp },
    { Id: 'Lights',     Name: 'Lights',     Glyph: 'Lights',     Tint: ['#ffe27a', '#a37b00'], Blurb: 'Beams, trail lamps and signals',           Mount: LightsApp },
    { Id: 'Climate',    Name: 'Climate',    Glyph: 'Climate',    Tint: ['#7af0e4', '#0f7d74'], Blurb: 'Two zones, fan and A/C',                   Mount: () => ClimateApp(ClimateCtx) },
    { Id: 'Media',      Name: 'Media',      Glyph: 'Media',      Tint: ['#b9a8ff', '#4c3a8f'], Blurb: 'Trail playlist',                           Mount: () => MediaApp(MediaCtx) },
    { Id: 'Vehicle',    Name: 'Vehicle',    Glyph: 'Vehicle',    Tint: ['#9aa4ae', '#3d454d'], Blurb: 'Range and facts',                          Mount: VehicleApp },
    { Id: 'Settings',   Name: 'Settings',   Glyph: 'Settings',   Tint: ['#e9edf0', '#5a636c'], Blurb: 'Brightness, accent and about',             Mount: () => SettingsApp(SettingsCtx) },
];
const Bodies = new Map();

function Present(App, Icon, Open)
{
    const Title = Find('ViewportTitle');
    if (Open)
    {
        const Body = Bodies.get(App.Id);
        if (WindowStack.firstChild !== Body.El) WindowStack.replaceChildren(Body.El);
        WindowStack.classList.add('On');
        ZoomFromIcon(WindowStack, Icon, true);
        Condition.App = App.Id;
        Display.classList.add('AppsOpen');
        Title.classList.add('Swap');
        setTimeout(() => { Title.textContent = AppTitles[App.Id]; Title.classList.remove('Swap'); }, 200);
        Orbit.Aim(CameraPresets[App.Id]);
        Orbit.Drift = App.Id === 'Vehicle' ? 0.12 : 0;
        Display.classList.toggle('LightsOn', App.Id === 'Lights');
        Fans.visible = App.Id === 'Sensors' && Condition.FanMode !== 'off';
        SlopePlate.visible = App.Id === 'Terrain' || App.Id === 'Tilt' || App.Id === 'Suspension';
        Edges.EnableEdges(WireLive());
        Edges.GlowAxles(1, 1);
        if (App.Id === 'Drivetrain') ApplySplitGlow();
        requestAnimationFrame(() => Body.Sync?.());
    }
    else
    {
        Condition.App = null;
        Display.classList.remove('AppsOpen');
        WindowStack.classList.remove('On');
        if (Icon) ZoomFromIcon(WindowStack, Icon, false);
        else WindowStack.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-in', fill: 'forwards' });
        Title.classList.add('Swap');
        setTimeout(() => { Title.textContent = 'Contour'; Title.classList.remove('Swap'); }, 200);
        Display.classList.remove('LightsOn');
        Fans.visible = false;
        SlopePlate.visible = false;
        Edges.EnableEdges(Condition.Skin === 'xray');
        Orbit.Aim(HomePreset, 1500);
        Orbit.Drift = 0.05;
    }
}

const Launcher = MountLauncher(Display, {
    Apps,
    HomeIds: Apps.map((App) => App.Id),
    DockIds: ['Terrain', 'Suspension', 'Navigate', 'Lights'],
    Widgets: [ClockWidget(), ModeWidget(), TyreWidget()],
    Variant: 'Line',
    Cols: 5,
    PerPage: 10,
    NavStyle: 'rail',
    SearchPlaceholder: 'Search apps',
    TrayFoot: 'Contour · 13 apps',
    Present,
    Announce,
});
Launcher.Root.querySelector('.LHome').after(WindowStack);   // window layers above the home grid, under tray and recents

//------------------------------------------------------------------------------------------------------------------------
//                                                    POWERTRAIN AND CABIN LINK
//------------------------------------------------------------------------------------------------------------------------

// 📝 The instrument cluster lives on the dashboard (Clusters/Ridge), not in this HMI. When it is open the link feeds
//    speed, gear, pedals and g forces here and this HMI sends its lamp switches back; alone, the car stands parked.

// The footer selector follows whichever powertrain is live.
let ShownSelector = '';
function RefreshSelector()
{
    if (Motion.Selector === ShownSelector) return;
    ShownSelector = Motion.Selector;
    const Row = Find('GearRow'), Button = Row.querySelector(`[data-gear="${ShownSelector}"]`);
    Row.querySelectorAll('button').forEach((Each) => Each.classList.toggle('On', Each === Button));
    Row.querySelector('i').style.transform = `translateX(${Button.offsetLeft}px)`;
    Condition.Gear = ShownSelector;
}

Find('SkinSwitch').addEventListener('click', (Press) =>
{
    const Button = Press.target.closest('button');
    if (!Button) return;
    Condition.Skin = Button.dataset.skin;
    const Switch = Find('SkinSwitch');
    Switch.querySelectorAll('button').forEach((Each) => Each.classList.toggle('On', Each === Button));
    Switch.querySelector('i').style.transform = `translateX(${Condition.Skin === 'xray' ? 70 : 0}px)`;
    Edges.EnableEdges(WireLive());
});

Find('GearRow').addEventListener('click', (Press) =>
{
    const Button = Press.target.closest('button');
    if (!Button) return;
    Train.SetSelector(Button.dataset.gear);
    Link.Send('Selector', { Selector: Button.dataset.gear });
    if ((Button.dataset.gear === 'P' || Button.dataset.gear === 'R') && Motion.Kmh > 6) Announce(`Slow down to <b>${Button.dataset.gear === 'P' ? 'park' : 'reverse'}</b>`);
});

function BuildHeadingTape()
{
    const Labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    let Html = '';
    for (let Lap = -1; Lap <= 1; Lap++) for (let Degree = 0; Degree < 360; Degree += 15) Html += `<span>${Labels[Degree] || ''}</span>`;
    Find('TapeTrack').innerHTML = Html;
}

function RefreshHeading()
{
    const Heading = ((Condition.Heading % 360) + 360) % 360;
    Find('TapeTrack').style.transform = `translateX(${210 - (24 + Heading / 15) * 30 - 15}px)`;
    Find('HeadingText').textContent   = HeadingText();
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    FRAME STEP
//------------------------------------------------------------------------------------------------------------------------

const DampRates = { Soft: 2.2, Balanced: 4, Firm: 7 };
let ShownSpeed = -1, ClockTick = 0;
function Step(Delta, Elapsed)
{
    ElapsedNow = Elapsed;
    Orbit.Advance(Delta);
    AdvanceDial(Delta);
    TerrainUniforms.Clock.value = Elapsed;

    // Body pose: replay sways the carriage over a synthetic trail; otherwise ease to the pad pose.
    if (Condition.Replay) SetPose(Math.sin(Elapsed * 0.9) * 14 + Math.sin(Elapsed * 2.3) * 4, Math.sin(Elapsed * 0.63 + 1) * 12 + Math.sin(Elapsed * 1.7) * 3);
    const Follow = 1 - Math.exp(-Delta * 6);
    Condition.PitchNow += (Condition.Pitch - Condition.PitchNow) * Follow;
    Condition.RollNow  += (Condition.Roll - Condition.RollNow) * Follow;
    Carriage.rotation.set(THREE.MathUtils.degToRad(Condition.RollNow), 0, THREE.MathUtils.degToRad(Condition.PitchNow), 'ZXY');
    RefreshPose();

    // Per-corner suspension: heights ease at the damping rate; their spread leans the body on top of the g pose.
    const DampFollow = 1 - Math.exp(-Delta * DampRates[Condition.Damping]);
    for (let Corner = 0; Corner < 4; Corner++) Condition.CornersNow[Corner] += (Condition.Corners[Corner] - Condition.CornersNow[Corner]) * DampFollow;
    const [FL, FR, RL, RR] = Condition.CornersNow;
    Vehicle.BodyMount.position.y = BaseBodyHeight + (FL + FR + RL + RR) / 4000;
    const SuspPitch = THREE.MathUtils.degToRad(Math.atan(((FL + FR - RL - RR) / 2) / 1000 / 5.6) * 180 / Math.PI);
    const SuspRoll  = THREE.MathUtils.degToRad(Math.atan(((FL + RL - FR - RR) / 2) / 1000 / 2.0) * 180 / Math.PI);

    // Wheels roll with the powertrain (or the trail replay); the body squats and leans with the g forces.
    // The Ridge dashboard cluster drives when it is open (cabin link); otherwise the HMI's own powertrain idles.
    Train.Step();
    Motion = Link.Fresh('Drive') || Train;
    RefreshSelector();
    Condition.Speed = Condition.Replay ? Math.max(7, Motion.Kmh) : Motion.Kmh;
    const Spin = (Motion.Velocity < 0 ? 1 : -1) * Condition.Speed / 3.6 / 0.509 * Delta;
    for (const Wheel of Vehicle.Wheels) Wheel.Spin.rotation.z += Spin;
    Vehicle.BodyMount.rotation.z += (THREE.MathUtils.clamp(Motion.GLong, -1, 1) * 0.022 + SuspPitch - Vehicle.BodyMount.rotation.z) * Follow;
    Vehicle.BodyMount.rotation.x += (THREE.MathUtils.clamp(Motion.GLat, -1, 1) * 0.03 + SuspRoll - Vehicle.BodyMount.rotation.x) * Follow;
    Lamps.State.Brake = Motion.Brake > 0.08 ? 1 : 0;
    Lamps.State.Reverse = Motion.Selector === 'R';
    if (Elapsed - LampSent > 0.4) { LampSent = Elapsed; Link.Send('Lamps', { ...Lamps.State }); }
    Lamps.Speed = Condition.Speed;
    Lamps.Step();
    if (Condition.App === 'Lights') { SyncTelltales(Find('TelltaleRow'), Lamps); RefreshLampMap(); }
    if (Math.round(Condition.Speed) !== ShownSpeed) { ShownSpeed = Math.round(Condition.Speed); Find('SpeedText').textContent = ShownSpeed; }
    if (Condition.Replay) Condition.Heading += Delta * 6 * Math.sin(Elapsed * 0.2);
    RefreshHeading();

    UnderGlow.material.opacity += ((Condition.Underbody ? 0.9 : 0) - UnderGlow.material.opacity) * (1 - Math.exp(-Delta * 5));
    if (Fans.visible) { AdvanceFans(Elapsed); RefreshQuarters(); }
    Edges.Step(Delta);

    // App bodies: the open app steps live; media keeps playing in the background.
    if (Condition.App) Bodies.get(Condition.App)?.Step?.(Delta, Elapsed);
    if (Condition.App !== 'Media') Bodies.get('Media')?.Step?.(Delta, Elapsed);
    ClockTick += Delta;
    if (ClockTick > 1) { ClockTick = 0; RefreshClockWidget(); }

    Renderer.render(Scene, Camera);
    PlaceCallouts();
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    MAIN
//------------------------------------------------------------------------------------------------------------------------

for (const App of Apps) Bodies.set(App.Id, App.Mount());
TerrainBody = Bodies.get('Terrain');
TiltBody    = Bodies.get('Tilt');
SensorsBody = Bodies.get('Sensors');
LightsBody  = Bodies.get('Lights');
VehicleBody = Bodies.get('Vehicle');

BuildHeadingTape();
Find('GearRow').querySelector('i').style.transform = 'translateX(0px)';
SelectMode(0, true);
SetLamps({ Beam: 'Low' });
Find('Clock').textContent = ClockText();
setInterval(() => { Find('Clock').textContent = ClockText(); }, 15000);
RefreshClockWidget();
AdvanceFans(0);
RunLoop(Step);
window.HmiCondition = { Condition, OpenMenu: (Id) => Launcher.OpenApp(Id), OpenApp: (Id) => Launcher.OpenApp(Id), GoHome: Launcher.GoHome, SelectMode, SetPose, Orbit, Train, Link, Lamps, SetLamps, Launcher };  // 🔍 exposed for the capture script

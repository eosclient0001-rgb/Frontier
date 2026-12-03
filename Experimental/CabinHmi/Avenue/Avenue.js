// AVENUE — CABIN HMI PROTOTYPE D
// 🧩 An Android-for-vehicles launcher for the ControlVehicle. A dark configurator studio hosts the car behind a real
//    Android-style shell: lock screen with stacked clock, home with live widgets and a voice bar, a searchable app
//    drawer, a swipe-down control centre, recents, a daydream screensaver — and nine apps, led by the Configurator
//    (every car function in one app: x-ray hologram drivetrain, pitch/roll inclinometer, chassis, drive, lights,
//    climate, seats, tyres), plus Paint, Navigation, Feed, Messages, Play Store, Game Centre and HMI Settings.
//    References: SourceImages/Avenue-Ref-1…4 (x-ray drivetrain, lock/home, drawer, pitch & roll).

import { THREE, AssembleVehicle, DefaultFinish, PanelEnvironment, Family, MirrorTwin } from '../Shared/VehicleAssembly.js';
import { FitDisplay, CameraOrbit, RollNumber, BindRipples, ClockText, RunLoop } from '../Shared/DisplayKit.js';
import { Powertrain } from '../Shared/Powertrain.js';
import { MountLamps } from '../Shared/LampRig.js';
import { OpenLink } from '../Shared/CabinLink.js';

const Train = new Powertrain({ Ratios: [3.6, 2.4, 1.75, 1.32, 1.02, 0.8], Final: 3.4, Redline: 6200, Limit: 6900, PeakTorque: 520, Mass: 1580, Tank: 55 });
const Link  = OpenLink('Avenue');
let Motion = Train;

//------------------------------------------------------------------------------------------------------------------------
//                                                    CONSTANTS
//------------------------------------------------------------------------------------------------------------------------

const DisplayWidth = 1600, DisplayHeight = 900;
const TAU = Math.PI * 2;

const Icons = {
    Configurator: '<path d="M5.5 17h13l-1.4-4.6a2 2 0 0 0-1.9-1.4H8.8a2 2 0 0 0-1.9 1.4Z"/><path d="M5.5 17v2h2.4M18.5 17v2h-2.4"/><circle cx="9" cy="17.6" r="1.5"/><circle cx="15" cy="17.6" r="1.5"/><path d="M9 7.5h6M12 4.5v3"/>',
    Paint:        '<path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11Z"/><path d="M9.5 13.5a2.5 2.5 0 0 0 2.5 2.5"/>',
    Navigate:     '<path d="M12 3 5 20l7-4 7 4Z"/><path d="M12 16V9"/>',
    Feed:         '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8 9h8M8 13h8M8 17h4.5"/>',
    Messages:     '<path d="M21 12a8 8 0 0 1-8 8c-1.5 0-3-.4-4.2-1.1L3 20l1.2-4.1A8 8 0 1 1 21 12Z"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01"/>',
    Store:        '<path d="M7 4.5v15l12-7.5Z"/><circle cx="7" cy="4.5" r="1.4"/><circle cx="7" cy="19.5" r="1.4"/>',
    Games:        '<path d="M7.5 9h9a5 5 0 0 1 5 5c0 2.5-1.8 4-3.6 4-1.4 0-2.3-.8-3.2-2H9.3c-.9 1.2-1.8 2-3.2 2-1.8 0-3.6-1.5-3.6-4a5 5 0 0 1 5-5Z"/><path d="M8 12v4M6 14h4"/><circle cx="16" cy="13" r="0.9" fill="currentColor" stroke="none"/><circle cx="18.3" cy="15.3" r="0.9" fill="currentColor" stroke="none"/>',
    Settings:     '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3.4M12 17.8v3.4M2.8 12h3.4M17.8 12h3.4M5.5 5.5l2.4 2.4M16.1 16.1l2.4 2.4M5.5 18.5l2.4-2.4M16.1 7.9l2.4-2.4"/>',
    Dashcam:      '<rect x="3" y="7" width="13" height="10" rx="2.5"/><path d="M16 10.5l5-2.5v8l-5-2.5"/><circle cx="8" cy="12" r="1.6"/>',
    LapTimer:     '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 2M9.5 2.5h5M12 2.5v3"/>',
    CampMode:     '<path d="M12 4 3 20h18Z"/><path d="M12 4v16M8.5 20 12 13l3.5 7"/>',
    Sentry:       '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6Z"/><circle cx="12" cy="11" r="2.2"/>',
    Back:         '<path d="M15 5l-7 7 7 7"/>',
    Close:        '<path d="M6 6l12 12M18 6 6 18"/>',
    Send:         '<path d="M4 12 20 4l-5 8 5 8Z"/><path d="M20 4 9.5 12.5"/>',
    Mic:          '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4"/>',
};
const Svg = (Name) => `<svg viewBox="0 0 24 24">${Icons[Name] || '<circle cx="12" cy="12" r="8"/>'}</svg>`;

const AccentTones = [
    { Name: 'Teal',   A: '#35f2d8' }, { Name: 'Amber',  A: '#ff7a1a' }, { Name: 'Violet', A: '#a98cff' },
    { Name: 'Sky',    A: '#58c8ff' }, { Name: 'Rose',   A: '#ff6a8a' }, { Name: 'Lime',   A: '#b6f25a' },
];
const PaintTones = [
    ['Lunar silver', '#c8ccd4'], ['Graphite', '#3a4048'], ['Midnight teal', '#0f4a44'], ['Aurora teal', '#18b59c'],
    ['Ember orange', '#d6541e'], ['Solar yellow', '#e0b32a'], ['Glacier blue', '#7fb4e8'], ['Deep violet', '#4a3a78'],
    ['Rosso', '#a01620'], ['Moss', '#4a5a30'], ['Sand', '#c2a87e'], ['Stealth black', '#101214'],
];
const Wallpapers = [
    { Name: 'Studio',  Fog: '#05070a', Under: '#35f2d8', UnderLevel: 0.25, Panels: null  },
    { Name: 'Dusk',    Fog: '#140a18', Under: '#b478ff', UnderLevel: 0.4,  Panels: 'dusk' },
    { Name: 'Aurora',  Fog: '#041410', Under: '#4dff88', UnderLevel: 0.45, Panels: 'aurora' },
];
const CameraPresets = {
    Home:    { Target: [0.1, 0.95, 0],  Radius: 13,   Yaw: 0.72,  Pitch: 0.1 },
    Stage:   { Target: [-1.9, 0.8, 0],  Radius: 11,   Yaw: 0.62,  Pitch: 0.14 },
    TopXray: { Target: [-1.3, 0.6, 0],  Radius: 12.5, Yaw: 0.02,  Pitch: 1.2 },
    Inclino: { Target: [-1.6, 0.85, 0], Radius: 11,   Yaw: 1.45,  Pitch: 0.12 },
    Paint:   { Target: [-1.7, 0.95, 0], Radius: 10.5, Yaw: 0.55,  Pitch: 0.13 },
    Lamps:   { Target: [-1.1, 0.7, 0],  Radius: 12.5, Yaw: 0.8,   Pitch: 0.16 },
};

//------------------------------------------------------------------------------------------------------------------------
//                                                    DOCUMENT + CONDITION
//------------------------------------------------------------------------------------------------------------------------

const Display = document.getElementById('Display');
const Find    = (Id) => document.getElementById(Id);
const All     = (Selector) => [...Display.querySelectorAll(Selector)];
FitDisplay(Display, DisplayWidth, DisplayHeight);
BindRipples(Display);

let ToastTimer = 0;
function Toast(Text)
{
    if (!Condition.Notes) return;
    const Element = Find('Toast');
    Element.textContent = Text;
    Element.classList.add('On');
    clearTimeout(ToastTimer);
    ToastTimer = setTimeout(() => Element.classList.remove('On'), 2400);
}

const Condition = {
    Screen:    'Lock',               // Lock · Home · Drawer · App · Recents
    App:       null,
    Locked:    true,
    Charge:    78,                   // [%]
    Range:     486,                  // [km]
    Temps:     [21, 21],             // [°C]
    Fan:       3,
    SeatHeat:  [1, 0],
    Pressures: [2.4, 2.4, 2.4, 2.4], // [bar]
    Picked:    0,
    Mode:      'Tour',
    Height:    0.55,                 // ride height 0..1
    Xray:      0,                    // eased hologram level
    Pitch:     0, Roll: 0,           // [°] inclinometer
    PitchGoal: 0, RollGoal: 0,
    Bright:    1,
    Accent:    0,
    Theme:     'Dark',
    Wall:      0,
    SaverAfter: 60,                  // [s] 0 = off
    Animations: true,
    Notes:     true,
    Turntable: true,
    Paint:     '#c8ccd4',
    Finish:    'Gloss',
    Tune:      { Name: 'Midnight Cartography', Artist: 'Sela Moore', On: false, Fill: 0.42 },
    Unread:    0,
    Speed:     0,
    Heading:   218,
};

//------------------------------------------------------------------------------------------------------------------------
//                                                    RENDERER AND SCENE
//------------------------------------------------------------------------------------------------------------------------

const Canvas   = Find('Scene');
const Renderer = new THREE.WebGLRenderer({ canvas: Canvas, antialias: true });
Renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
Renderer.setSize(DisplayWidth, DisplayHeight, false);
Renderer.toneMapping = THREE.ACESFilmicToneMapping;
Renderer.toneMappingExposure = 1.05;
Renderer.outputColorSpace = THREE.SRGBColorSpace;

const Scene = new THREE.Scene();
Scene.fog = new THREE.Fog('#05070a', 26, 90);
Scene.background = new THREE.Color('#04060a');
const EnvDark = PanelEnvironment(Renderer, [
    { Colour: '#e8f4f0', Intensity: 3.2, Position: [0, 9, 0],     Size: [12, 7] },
    { Colour: '#35f2d8', Intensity: 1.4, Position: [-8, 2, -7],   Size: [10, 2] },
    { Colour: '#ff7a1a', Intensity: 0.9, Position: [8, 1.5, 6],   Size: [7, 2] },
    { Colour: '#223038', Intensity: 1.0, Position: [0, -4, 0],    Size: [20, 20] },
], '#04060a');
Scene.environment = EnvDark;
Scene.environmentIntensity = 1.2;

const Camera = new THREE.PerspectiveCamera(30, DisplayWidth / DisplayHeight, 0.1, 400);
const Orbit  = new CameraOrbit(Camera, Canvas, { ...CameraPresets.Home, RadiusLimits: [7, 22], PitchLimits: [0.02, 1.25] });

const Key = new THREE.DirectionalLight('#e8f4f0', 2.6);
Key.position.set(-6, 9, 4);
const Rim = new THREE.DirectionalLight('#35f2d8', 1.1);
Rim.position.set(7, 3, -7);
const UnderLight = new THREE.PointLight('#35f2d8', 4, 8, 1.8);
UnderLight.position.set(0, 0.3, 0);
Scene.add(Key, Rim, UnderLight);

// Studio floor: dark gloss over a mirror twin, plus a faint teal pool.
const Floor = new THREE.Mesh(new THREE.CircleGeometry(60, 72).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: '#0a0e12', roughness: 0.32, metalness: 0.1, clearcoat: 0.7, clearcoatRoughness: 0.2, transparent: true, opacity: 0.96 }));
Floor.position.y = 0.001;
Scene.add(Floor);
function GlowSprite(Colour, Scale, Opacity)
{
    const Paint = document.createElement('canvas');
    Paint.width = Paint.height = 128;
    const Pen = Paint.getContext('2d');
    const Fall = Pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    Fall.addColorStop(0, Colour); Fall.addColorStop(1, 'rgba(0,0,0,0)');
    Pen.fillStyle = Fall; Pen.fillRect(0, 0, 128, 128);
    const Tex = new THREE.CanvasTexture(Paint);
    Tex.colorSpace = THREE.SRGBColorSpace;
    const Sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex, transparent: true, opacity: Opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    Sprite.scale.set(Scale[0], Scale[1], 1);
    return Sprite;
}
const UnderPool = GlowSprite('rgba(53,242,216,1)', [9, 4.4], 0.25);
UnderPool.position.y = 0.03;
Scene.add(UnderPool);

// Turntable disc under the car (configurator style).
const Disc = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.75, 0.06, 72), new THREE.MeshStandardMaterial({ color: '#10161b', roughness: 0.4, metalness: 0.5 }));
Disc.position.y = 0.03;
const DiscRing = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.02, 8, 96).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#35f2d8', transparent: true, opacity: 0.4, toneMapped: false }));
DiscRing.position.y = 0.065;
Scene.add(Disc, DiscRing);

//------------------------------------------------------------------------------------------------------------------------
//                                                    VEHICLE + X-RAY HOLOGRAM (ref 1)
//------------------------------------------------------------------------------------------------------------------------

const Finish = DefaultFinish({
    [Family.BodyCoat]:  { color: '#c8ccd4', roughness: 0.3, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 },
    [Family.Trim]:      { color: '#20262c', roughness: 0.4, metalness: 0.5 },
    [Family.Hub]:       { color: '#c3c9d2', roughness: 0.2, metalness: 1 },
    [Family.Headlight]: { color: '#aab4c4', emissive: '#c8d4ea', emissiveIntensity: 0.55 },
    [Family.Taillight]: { emissive: '#ff1f3a', emissiveIntensity: 2.2 },
});
const FadeMats = Object.values(Finish);
let Vehicle = null, VehicleTwin = null, Lamps = null;

const Holo = new THREE.Group();
Holo.visible = false;
Scene.add(Holo);
const HoloMats = [];
function HoloMat(Colour, Opacity = 0.22)
{
    const Material = new THREE.MeshBasicMaterial({ color: Colour, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    Material.userData.Full = Opacity;
    HoloMats.push(Material);
    return Material;
}
function HoloPart(Geometry, Colour, Opacity, At)
{
    const Group = new THREE.Group();
    Group.position.set(...At);
    Group.add(new THREE.Mesh(Geometry, HoloMat(Colour, Opacity)));
    Group.add(new THREE.LineSegments(new THREE.EdgesGeometry(Geometry, 18), HoloMat(Colour, Opacity * 2.6)));
    Holo.add(Group);
    return Group;
}

let XrayEdges = [];
function BuildXray(Car)
{
    // Body feature edges (teal) plus per-axle wheel edges: teal front, amber rear — the ref-1 palette.
    const Teal = '#35f2d8', Amber = '#ff7a1a';
    const EdgeLine = (Mesh, Colour, Opacity) =>
    {
        const Line = new THREE.LineSegments(new THREE.EdgesGeometry(Mesh.geometry, 24), HoloMat(Colour, Opacity));
        Line.material.blending = THREE.NormalBlending;
        Line.raycast = () => {};
        Mesh.add(Line);
        XrayEdges.push(Line);
    };
    if (Car.Body) EdgeLine(Car.Body, Teal, 0.5);
    for (const Wheel of Car.Wheels ?? [])
        for (const Part of Wheel.Spin.children[0]?.children ?? [])
            if (Part.geometry) EdgeLine(Part, Wheel.Front ? Teal : Amber, 0.55);

    // Hologram drivetrain: engine, battery slab, both diffs, shafts and motors (ref 1, top pair).
    const Rear = Car.Wheels.filter((Wheel) => !Wheel.Front)[0];
    const AxleY = Rear ? Rear.Mount.y : 0.36, RearX = Rear ? Rear.Mount.x : -1.45, Track = Rear ? Math.abs(Rear.Mount.z) : 0.85;
    const Front = Car.Wheels.filter((Wheel) => Wheel.Front)[0];
    const FrontX = Front ? Front.Mount.x : 1.5;
    HoloPart(new THREE.BoxGeometry(1.05, 0.5, 0.8), '#4dff88', 0.2, [1.5, AxleY + 0.3, 0]);            // engine
    HoloPart(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 12), '#8affc0', 0.3, [1.32, AxleY + 0.62, -0.2]);
    HoloPart(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 12), '#8affc0', 0.3, [1.68, AxleY + 0.62, 0.2]);
    HoloPart(new THREE.BoxGeometry(1.7, 0.13, 1.1), '#35f2d8', 0.16, [-0.2, 0.32, 0]);                // battery
    HoloPart(new THREE.CylinderGeometry(0.2, 0.2, 0.42, 20).rotateZ(Math.PI / 2), '#4dff88', 0.22, [0.75, AxleY + 0.05, 0]); // e-motor
    HoloPart(new THREE.SphereGeometry(0.15, 16, 10), '#ff7a1a', 0.3, [RearX, AxleY, 0]);              // rear diff
    HoloPart(new THREE.SphereGeometry(0.12, 16, 10), '#35f2d8', 0.26, [FrontX, AxleY, 0]);            // front diff
    const Shaft = (From, To, Colour) =>
    {
        const A = new THREE.Vector3(...From), B = new THREE.Vector3(...To);
        const Length = A.distanceTo(B);
        const Mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, Length, 8), HoloMat(Colour, 0.5));
        Mesh.position.copy(A).lerp(B, 0.5);
        Mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
        Holo.add(Mesh);
    };
    Shaft([0.95, AxleY + 0.1, 0], [RearX, AxleY, 0], '#ff7a1a');
    Shaft([1.0, AxleY + 0.12, 0], [FrontX, AxleY, 0], '#35f2d8');
    for (const X of [RearX, FrontX]) for (const Side of [1, -1])
        Shaft([X, AxleY, 0], [X, AxleY, Side * (Track - 0.1)], Side > 0 ? '#35f2d8' : '#ff7a1a');
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    LAUNCHER CORE
//------------------------------------------------------------------------------------------------------------------------

const AppHost = Find('AppHost');
const Running = [];                  // [{App, El}] in open order
let ZoomAnim = null;

const Apps = [];                     // registry: {Id, Name, Icon, Tint, Blurb, Build(), Stage?}
function RegisterApp(App) { Apps.push(App); return App; }

function IconButton(App, InDock = false, Click = null)
{
    const Button = document.createElement('button');
    Button.className = 'AppIcon' + (InDock ? ' DockIcon' : '');
    Button.dataset.app = App.Id;
    Button.dataset.ripple = '';
    Button.style.setProperty('--TintA', App.Tint[0]);
    Button.style.setProperty('--TintB', App.Tint[1]);
    Button.innerHTML = `<span class="Tile">${Svg(App.Icon)}</span><span>${App.Name}</span>`;
    if (App.Id === 'Messages' && Condition.Unread) Button.insertAdjacentHTML('beforeend', `<i class="Badge">${Condition.Unread}</i>`);
    if (Running.some((Run) => Run.App === App)) Button.insertAdjacentHTML('beforeend', '<i class="RunDot"></i>');
    Button.addEventListener('click', () => Click ? Click() : OpenApp(App.Id, Button));
    return Button;
}
function RefreshIcons()
{
    const Home = Find('HomeGrid');
    Home.replaceChildren(...Apps.filter((App) => App.Home !== false).map((App) => IconButton(App)));
    const Dock = Find('DockRow');
    Dock.replaceChildren(...['Navigate', 'Messages', 'Configurator', 'Tune'].map((Id) => Apps.find((App) => App.Id === Id)).filter(Boolean).map((App) => IconButton(App, true)));
    const DrawerKey = IconButton({ Id: '_Drawer', Name: 'Apps', Icon: 'Games', Tint: ['#3c4a48', '#16211e'] }, true, () => ShowScreen('Drawer'));
    DrawerKey.classList.add('DockKey');
    DrawerKey.querySelector('.Tile').innerHTML = '<svg viewBox="0 0 24 24"><circle cx="5" cy="5" r="1.7"/><circle cx="12" cy="5" r="1.7"/><circle cx="19" cy="5" r="1.7"/><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/><circle cx="5" cy="19" r="1.7"/><circle cx="12" cy="19" r="1.7"/><circle cx="19" cy="19" r="1.7"/></svg>';
    Dock.append(DrawerKey);
    RefreshDrawer();
}
function RefreshDrawer(Filter = '')
{
    const Grid = Find('DrawerGrid');
    const Term = Filter.trim().toLowerCase();
    const List = Apps.filter((App) => !Term || App.Name.toLowerCase().includes(Term));
    Grid.replaceChildren(...List.map((App) => IconButton(App)));
    Find('Drawer').classList.toggle('Empty', !List.length);
}
Find('DrawerFind').addEventListener('input', (Press) => RefreshDrawer(Press.target.value));

function ShowScreen(Screen)
{
    Condition.Screen = Screen;
    Display.dataset.screen = Screen;
    if (Screen === 'Home') { Orbit.Aim(CameraPresets.Home, 1100); Orbit.Drift = 0.02; }
    IdleKick();
}

// Window zoom: clone the icon tile, fly it to full screen, then reveal the app.
function ZoomFromIcon(IconButtonEl, Done)
{
    if (!Condition.Animations || !IconButtonEl) { Done(); return; }
    const Tile = IconButtonEl.querySelector('.Tile') ?? IconButtonEl;
    const From = Tile.getBoundingClientRect();
    const Host = Display.getBoundingClientRect();
    const Ghost = Tile.cloneNode(true);
    Object.assign(Ghost.style, { position: 'fixed', left: `${From.left}px`, top: `${From.top}px`, width: `${From.width}px`, height: `${From.height}px`, zIndex: 75, borderRadius: '19px', pointerEvents: 'none', margin: 0 });
    document.body.append(Ghost);
    ZoomAnim?.cancel();
    ZoomAnim = Ghost.animate([
        { left: `${From.left}px`, top: `${From.top}px`, width: `${From.width}px`, height: `${From.height}px`, borderRadius: '19px', opacity: 1 },
        { left: `${Host.left}px`, top: `${Host.top + 46 * (Host.height / DisplayHeight)}px`, width: `${Host.width}px`, height: `${Host.height - 80 * (Host.height / DisplayHeight)}px`, borderRadius: '0px', opacity: 0.9 },
    ], { duration: 380, easing: 'cubic-bezier(.3,1.05,.35,1)', fill: 'forwards' });
    ZoomAnim.finished.then(() => { Ghost.remove(); Done(); }).catch(() => { Ghost.remove(); Done(); });
}

function OpenApp(Id, IconEl = null)
{
    const App = Apps.find((Each) => Each.Id === Id);
    if (!App) return;
    const Live = Running.find((Run) => Run.App === App);
    const Show = () =>
    {
        if (Live) Running.splice(Running.indexOf(Live), 1);
        let Entry = Live;
        if (!Entry)
        {
            const El = App.Build();
            El.classList.add('App');
            if (App.Stage) El.classList.add('Stage');
            El.style.setProperty('--TintA', App.Tint[0]);
            El.style.setProperty('--TintB', App.Tint[1]);
            AppHost.append(El);
            Entry = { App, El };
        }
        Running.push(Entry);
        All('.App').forEach((Element) => Element.classList.toggle('On', Element === Entry.El));
        Condition.App = App.Id;
        Display.classList.toggle('StageApp', Boolean(App.Stage));
        ShowScreen('App');
        Entry.El.querySelector('.AppBody').scrollTop = 0;
        Entry.App.Open?.(Entry.El);
        RefreshIcons();
    };
    if (Condition.Screen === 'Drawer') ShowScreen('Home');
    if (IconEl) ZoomFromIcon(IconEl, Show); else Show();
    Toast(`${App.Name}`);
}
function CloseApp(App)
{
    const At = Running.findIndex((Run) => Run.App === App);
    if (At < 0) return;
    const [Entry] = Running.splice(At, 1);
    Entry.App.Close?.(Entry.El);
    Entry.El.classList.remove('On');
    if (Condition.App === App.Id) GoHome();
    RefreshIcons();
}
function GoHome()
{
    if (Condition.App)
    {
        const Live = Running.find((Run) => Run.App.Id === Condition.App);
        Live?.App.Close?.(Live.El);
    }
    Condition.App = null;
    All('.App').forEach((Element) => Element.classList.remove('On'));
    Display.classList.remove('RecentsOpen', 'ShadeOpen', 'StageApp');
    ShowScreen('Home');
    RefreshIcons();
}
function Back()
{
    if (Condition.Screen === 'Lock') return;
    if (Display.classList.contains('ShadeOpen')) { Display.classList.remove('ShadeOpen'); return; }
    if (Display.classList.contains('RecentsOpen')) { Display.classList.remove('RecentsOpen'); return; }
    if (Condition.Screen === 'Drawer') { ShowScreen('Home'); return; }
    if (Condition.Screen === 'App') { GoHome(); return; }
    ShowScreen('Home');
}

function RefreshRecents()
{
    const Row = Find('RecentsRow');
    if (!Running.length) { Row.innerHTML = '<div class="RecentsEmpty">No recent apps</div>'; return; }
    Row.replaceChildren(...[...Running].reverse().map((Run) =>
    {
        const Card = document.createElement('button');
        Card.className = 'Recent';
        Card.style.setProperty('--TintA', Run.App.Tint[0]);
        Card.style.setProperty('--TintB', Run.App.Tint[1]);
        Card.innerHTML = `<span class="Glyph">${Svg(Run.App.Icon)}</span><span class="Shut">${Svg('Close')}</span><span class="Tag"><span class="Mini">${Svg(Run.App.Icon)}</span><b>${Run.App.Name}</b></span>`;
        Card.addEventListener('click', (Press) => { if (Press.target.closest('.Shut')) { CloseApp(Run.App); RefreshRecents(); } else { Display.classList.remove('RecentsOpen'); OpenApp(Run.App.Id); } });
        return Card;
    }));
}
Find('RecentsClear').addEventListener('click', () => { [...Running].forEach((Run) => CloseApp(Run.App)); Display.classList.remove('RecentsOpen'); RefreshRecents(); });

// ---- Lock, unlock, power.
function Unlock()
{
    if (!Condition.Locked) return;
    Condition.Locked = false;
    ShowScreen('Home');
    Toast('Welcome back');
}
function LockNow()
{
    Condition.Locked = true;
    Display.classList.remove('ShadeOpen', 'RecentsOpen', 'SaverOn');
    GoHome();
    ShowScreen('Lock');
}
Find('PowerKey').addEventListener('click', (Press) => { Press.stopPropagation(); LockNow(); });
Find('LockLamps').addEventListener('click', () =>
{
    const On = !Find('LockLamps').classList.contains('On');
    Find('LockLamps').classList.toggle('On', On);
    Lamps?.Set(On ? { Beam: 'Low', FogFront: true } : { Beam: 'Off', FogFront: false });
    Toast(On ? 'Lamps flashed' : 'Lamps off');
});
Find('LockClimate').addEventListener('click', () =>
{
    const On = !Find('LockClimate').classList.contains('On');
    Find('LockClimate').classList.toggle('On', On);
    Toast(On ? 'Cabin pre-conditioning 21°' : 'Pre-conditioning off');
});
{
    let Start = null;
    const LockEl = Find('LockScreen');
    LockEl.addEventListener('pointerdown', (Press) => { Start = [Press.clientY, Press.pointerId]; LockEl.setPointerCapture(Press.pointerId); });
    LockEl.addEventListener('pointerup', (Press) => { if (Start && Start[0] - Press.clientY > 60) Unlock(); Start = null; });
    window.addEventListener('keydown', (Press) => { if (Condition.Locked && [' ', 'Enter', 'ArrowUp'].includes(Press.key)) Unlock(); });
}

// ---- Status bar → control centre.
{
    const Bar = Find('StatusBar');
    let Start = null;
    Bar.addEventListener('pointerdown', (Press) => { Start = [Press.clientY, Press.pointerId]; Bar.setPointerCapture(Press.pointerId); });
    Bar.addEventListener('pointerup', (Press) =>
    {
        if (!Start) return;
        const Drag = Press.clientY - Start[0];
        Start = null;
        if (Drag > 30 || Math.abs(Drag) < 6) { Display.classList.toggle('ShadeOpen'); RefreshShade(); }
    });
}

// ---- Gesture pill: tap = back · drag up = home · hold = recents.
{
    const Pill = Find('GestureBar');
    let Start = null, Held = 0;
    Pill.addEventListener('pointerdown', (Press) =>
    {
        Start = [Press.clientY, performance.now()];
        Pill.setPointerCapture(Press.pointerId);
        Pill.classList.add('Held');
        Held = setTimeout(() => { Start = null; Display.classList.toggle('RecentsOpen'); RefreshRecents(); }, 450);
    });
    Pill.addEventListener('pointerup', (Press) =>
    {
        clearTimeout(Held);
        Pill.classList.remove('Held');
        if (!Start) return;
        const [FromY, At] = Start;
        Start = null;
        if (FromY - Press.clientY > 26) GoHome();
        else if (performance.now() - At < 400) Back();
    });
    Pill.addEventListener('pointercancel', () => { clearTimeout(Held); Pill.classList.remove('Held'); Start = null; });
}
window.addEventListener('keydown', (Press) => { if (Press.key === 'Escape') Back(); });

// ---- Idle → daydream screensaver.
let IdleClock = 0;
function IdleKick()
{
    IdleClock = 0;
    if (Display.classList.contains('SaverOn')) Display.classList.remove('SaverOn');
}
for (const Event of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(Event, IdleKick, { passive: true });

//------------------------------------------------------------------------------------------------------------------------
//                                                    CONTROL CENTRE
//------------------------------------------------------------------------------------------------------------------------

const Tiles = [
    { Id: 'Lights',  Icon: 'Dashcam', Name: 'Headlamps', Sub: () => Lamps?.State.Beam ?? 'Off', On: () => (Lamps?.State.Beam ?? 'Off') !== 'Off',
      Flip: (El) => { const On = !Tiles[0].On(); Lamps?.Set({ Beam: On ? 'Low' : 'Off' }); El.classList.toggle('On', On); } },
    { Id: 'Lock',    Icon: 'Close',   Name: 'Central lock', Sub: () => Condition.LockedCar ? 'Locked' : 'Unlocked', On: () => Condition.LockedCar,
      Flip: (El) => { Condition.LockedCar = !Condition.LockedCar; El.classList.toggle('On', Condition.LockedCar); Toast(Condition.LockedCar ? 'Car locked' : 'Car unlocked'); } },
    { Id: 'Defrost', Icon: 'Climate', Name: 'Defrost', Sub: () => Condition.Defrost ? 'On' : 'Off', On: () => Condition.Defrost,
      Flip: (El) => { Condition.Defrost = !Condition.Defrost; El.classList.toggle('On', Condition.Defrost); } },
    { Id: 'Hotspot', Icon: 'Store',   Name: 'Hotspot', Sub: () => Condition.Hotspot ? 'Broadcasting' : 'Off', On: () => Condition.Hotspot,
      Flip: (El) => { Condition.Hotspot = !Condition.Hotspot; El.classList.toggle('On', Condition.Hotspot); } },
    { Id: 'Link',    Icon: 'Send',    Name: 'Phone link', Sub: () => 'Noor’s phone', On: () => true, Flip: () => Toast('Phone link is active') },
    { Id: 'Mute',    Icon: 'Mic',     Name: 'Cabin mute', Sub: () => Condition.Mute ? 'Muted' : 'Listening', On: () => Condition.Mute,
      Flip: (El) => { Condition.Mute = !Condition.Mute; El.classList.toggle('On', Condition.Mute); } },
];
Tiles.forEach((Tile) => { Tile.Icon = { Lights: 'Dashcam', Lock: 'Sentry', Defrost: 'Feed', Hotspot: 'Store', Link: 'Send', Mute: 'Mic' }[Tile.Id]; });
const Notes = [
    { From: 'K', Tint: ['#a98cff', '#5a3a9a'], Who: 'Kestrel', Text: 'Coffee at the lookout in 20?', Reply: true },
    { From: '⚡', Tint: ['#4dff88', '#1f7a58'], Who: 'Charging', Text: '78% · 4 h 10 m to full at 11 kW', Reply: false },
];
function RefreshShade()
{
    const Grid = Find('ShadeTiles');
    Grid.replaceChildren(...Tiles.map((Tile) =>
    {
        const Button = document.createElement('button');
        Button.className = 'ShadeTile' + (Tile.On() ? ' On' : '');
        Button.innerHTML = `${Svg(Tile.Icon)}<div><b>${Tile.Name}</b><small>${Tile.Sub()}</small></div>`;
        Button.addEventListener('click', () => { Tile.Flip(Button); Button.querySelector('small').textContent = Tile.Sub(); });
        return Button;
    }));
    const List = Find('ShadeNotes');
    List.replaceChildren(...Notes.map((Note, Index) =>
    {
        const Row = document.createElement('div');
        Row.className = 'ShadeNote';
        Row.style.setProperty('--TintA', Note.Tint[0]);
        Row.style.setProperty('--TintB', Note.Tint[1]);
        Row.innerHTML = `<span class="From">${Note.From}</span><div><b>${Note.Who}</b><small>${Note.Text}</small></div>${Note.Reply ? '<button>Reply</button>' : ''}`;
        Row.querySelector('button')?.addEventListener('click', () => { Display.classList.remove('ShadeOpen'); OpenApp('Messages'); });
        return Row;
    }));
}
BindSlider(Find('ShadeBright'), () => Condition.Bright, (Share) => { Condition.Bright = Share; });

// Tiny DOM slider used by the shade and several apps.
function BindSlider(El, Read, Apply)
{
    const Fill = El.querySelector('.Fill'), Knob = El.querySelector('.Knob');
    const Show = () => { const Share = Read(); Fill.style.width = `${Share * 100}%`; Knob.style.left = `${Share * 100}%`; };
    const From = (Press) => { const Box = El.getBoundingClientRect(); Apply(THREE.MathUtils.clamp((Press.clientX - Box.left) / Box.width, 0, 1)); Show(); };
    El.addEventListener('pointerdown', (Press) => { El.setPointerCapture(Press.pointerId); From(Press); });
    El.addEventListener('pointermove', (Press) => { if (Press.buttons) From(Press); });
    Show();
    return Show;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    APP SHELL
//------------------------------------------------------------------------------------------------------------------------

function AppShell(App, BodyHtml)
{
    const El = document.createElement('section');
    El.innerHTML = `
        <header class="AppBar">
            <span class="Mini">${Svg(App.Icon)}</span><h1>${App.Name}</h1><span class="About">${App.Blurb}</span>
        </header>
        <div class="AppBody">${BodyHtml}</div>`;
    El.querySelector('.AppBody').addEventListener('pointerdown', (Press) => Press.stopPropagation());
    return El;
}
const WirePills = (Root, Read, Choose) =>
{
    Root.querySelectorAll('button').forEach((Button) => Button.classList.toggle('On', Button.dataset.pill === Read()));
    Root.onclick = (Press) => { const Button = Press.target.closest('[data-pill]'); if (!Button) return; Choose(Button.dataset.pill); WirePills(Root, Read, Choose); };
};

//------------------------------------------------------------------------------------------------------------------------
//                                                    CONFIGURATOR (bundles every car function; ref 1 + ref 4)
//------------------------------------------------------------------------------------------------------------------------

const CfgTabs = [
    ['Overview', 'Navigate'], ['Chassis', 'Configurator'], ['Drive', 'Games'], ['Lights', 'Dashcam'],
    ['Climate', 'Feed'], ['Seats', 'CampMode'], ['Tyres', 'LapTimer'],
];
RegisterApp({
    Id: 'Configurator', Name: 'Configurator', Icon: 'Configurator', Tint: ['#35f2d8', '#0a4a40'], Stage: true,
    Blurb: 'Every car function · one app',
    Build()
    {
        const El = AppShell(this, `
            <div class="CfgGrid">
                <nav class="CfgRail">${CfgTabs.map(([Tab, Icon], Index) => `<button data-tab="${Tab}" class="${Index === 0 ? 'On' : ''}">${Svg(Icon)}${Tab}</button>`).join('')}</nav>
                <div class="CfgPage" id="CfgPage"></div>
            </div>`);
        const Page = El.querySelector('#CfgPage');
        const Pages = {
            Overview: `
                <h2>Overview</h2><p class="Lead">X-ray hologram · tap Chassis for the hardware view.</p>
                <div class="SpecGrid">
                    <div class="Spec"><b id="CfgSpeed">0<em> km/h</em></b><small>Speed</small></div>
                    <div class="Spec"><b>462<em> PS</em></b><small>System power</small></div>
                    <div class="Spec"><b id="CfgRange">486<em> km</em></b><small>Range</small></div>
                    <div class="Spec"><b id="CfgCharge">78<em> %</em></b><small>Battery</small></div>
                </div>
                <h3>Pitch &amp; roll</h3>
                <div class="Inclino">
                    <div class="IncCell"><small>Pitch</small><b id="IncPitch">0<em>°</em></b></div>
                    <div class="IncCell"><small>Roll</small><b id="IncRoll">0<em>°</em></b></div>
                    <div class="IncDial"><i class="Axis"></i><i class="HorizonLine" id="IncLine"></i></div>
                </div>
                <div class="KeyRow" style="margin-top:12px" id="IncPose">
                    <button class="Key On" data-pose="0,0">Level</button><button class="Key" data-pose="-8,0">Climb 8°</button>
                    <button class="Key" data-pose="7,0">Descent 7°</button><button class="Key" data-pose="0,-6">Tilt left</button><button class="Key" data-pose="0,6">Tilt right</button>
                </div>`,
            Chassis: `
                <h2>Chassis</h2><p class="Lead">Hologram, ride height and the bones underneath.</p>
                <div class="Sheet">
                    <div class="ToggleRow"><span>X-ray hologram<small>Edges, drivetrain and shafts</small></span><button class="Toggle On" data-tog="xray"><i></i></button></div>
                    <div class="ToggleRow"><span>Turntable<small>Slow rotation on the stage</small></span><button class="Toggle On" data-tog="turn"><i></i></button></div>
                    <div class="ToggleRow"><span>Ride height</span></div>
                    <div class="Slider" id="CfgHeight"><i class="Fill"></i><i class="Knob"></i></div>
                </div>`,
            Drive: `
                <h2>Drive</h2><p class="Lead">Modes and a demo drive on the stage.</p>
                <div class="Pills" id="CfgModes"><button data-pill="Eco">Eco</button><button data-pill="Tour" class="On">Tour</button><button data-pill="Sport">Sport</button><button data-pill="Tow">Tow</button></div>
                <div class="Sheet" style="margin-top:14px">
                    <div class="Rows">
                        <span>Speed</span><b id="CfgDriveSpeed">0 km/h</b>
                        <span>Motor</span><b id="CfgRpm">820 rpm</b>
                        <span>Gear</span><b id="CfgGear">P</b>
                    </div>
                    <div class="KeyRow" style="margin-top:14px"><button class="Key Accent" id="CfgDemo">Start demo drive</button></div>
                </div>`,
            Lights: `
                <h2>Lights</h2><p class="Lead">Beams bloom on the car itself.</p>
                <div class="Pills" id="CfgBeams"><button data-pill="Off">Off</button><button data-pill="Auto">Auto</button><button data-pill="Parking">Park</button><button data-pill="Low">Low</button><button data-pill="High">High</button></div>
                <h3>Lamps</h3>
                <div class="LampGrid">
                    <button class="LampKey" data-lamp="FogFront">${Svg('Dashcam')}Front fog</button>
                    <button class="LampKey" data-lamp="FogRear">${Svg('Dashcam')}Rear fog</button>
                    <button class="LampKey" data-lamp="Welcome">${Svg('Dashcam')}Welcome</button>
                </div>`,
            Climate: `
                <h2>Climate</h2><p class="Lead">Two zones, one calm cabin.</p>
                <div class="Sheet">
                    <div class="ToggleRow"><span>Driver</span><span class="Stepper"><button data-zone="0" data-step="-0.5">−</button><b id="CfgTemp0">21.0<em>°</em></b><button data-zone="0" data-step="0.5">+</button></span></div>
                    <div class="ToggleRow"><span>Passenger</span><span class="Stepper"><button data-zone="1" data-step="-0.5">−</button><b id="CfgTemp1">21.0<em>°</em></b><button data-zone="1" data-step="0.5">+</button></span></div>
                    <div class="ToggleRow"><span>Fan</span></div>
                    <div class="Slider" id="CfgFan"><i class="Fill"></i><i class="Knob"></i></div>
                </div>`,
            Seats: `
                <h2>Seats</h2><p class="Lead">Heat levels for both front seats.</p>
                <div class="Sheet">
                    <div class="ToggleRow"><span>Driver heat</span><span class="Stepper"><button data-seat="0" data-step="-1">−</button><b id="CfgSeat0">1</b><button data-seat="0" data-step="1">+</button></span></div>
                    <div class="ToggleRow"><span>Passenger heat</span><span class="Stepper"><button data-seat="1" data-step="-1">−</button><b id="CfgSeat1">0</b><button data-seat="1" data-step="1">+</button></span></div>
                </div>`,
            Tyres: `
                <h2>Tyres</h2><p class="Lead">Pressures per corner.</p>
                <div class="TyreGrid" id="CfgTyres"></div>
                <div class="KeyRow" style="margin-top:12px">
                    <button class="Key" data-preset="2.7">Eco · 2.7</button><button class="Key" data-preset="2.4">Comfort · 2.4</button><button class="Key" data-preset="2.1">Soft · 2.1</button>
                </div>
                <div class="Sheet" style="margin-top:14px"><div class="ToggleRow"><span id="CfgPickedName">Front left</span><span class="Stepper"><button data-psi="-0.1">−</button><b id="CfgPickedPsi">2.40<em> bar</em></b><button data-psi="0.1">+</button></span></div></div>`,
        };
        const TyreNames = ['Front left', 'Front right', 'Rear left', 'Rear right'];
        const RefreshTyres = () =>
        {
            const Grid = Page.querySelector('#CfgTyres');
            if (!Grid) return;
            Grid.replaceChildren(...Condition.Pressures.map((Bar, Index) =>
            {
                const Cell = document.createElement('button');
                Cell.className = 'TyreCell' + (Index === Condition.Picked ? ' Picked' : '');
                Cell.innerHTML = `<b>${Bar.toFixed(2)}<em> bar</em></b><small>${TyreNames[Index]}</small>`;
                Cell.addEventListener('click', () => { Condition.Picked = Index; RefreshTyres(); RefreshPicked(); });
                return Cell;
            }));
        };
        const RefreshPicked = () =>
        {
            const Name = Page.querySelector('#CfgPickedName'), Psi = Page.querySelector('#CfgPickedPsi');
            if (!Name) return;
            Name.textContent = TyreNames[Condition.Picked];
            Psi.innerHTML = `${Condition.Pressures[Condition.Picked].toFixed(2)}<em> bar</em>`;
        };
        const Show = (Tab) =>
        {
            El.querySelectorAll('.CfgRail button').forEach((Button) => Button.classList.toggle('On', Button.dataset.tab === Tab));
            Page.innerHTML = Pages[Tab];
            if (Tab === 'Overview')
            {
                Orbit.Aim(CameraPresets.Inclino, 1200);
                Page.querySelectorAll('#IncPose [data-pose]').forEach((Button) => Button.addEventListener('click', () =>
                {
                    Page.querySelectorAll('#IncPose .Key').forEach((KeyEl) => KeyEl.classList.toggle('On', KeyEl === Button));
                    const [Pitch, Roll] = Button.dataset.pose.split(',').map(Number);
                    Condition.PitchGoal = Pitch; Condition.RollGoal = Roll;
                }));
            }
            else if (Tab === 'Chassis')
            {
                Orbit.Aim(CameraPresets.TopXray, 1400);
                Page.querySelector('[data-tog="xray"]').classList.toggle('On', Condition.XrayGoal !== 0);
                Page.querySelector('[data-tog="turn"]').classList.toggle('On', Condition.Turntable);
                BindSlider(Page.querySelector('#CfgHeight'), () => Condition.Height, (Share) => { Condition.Height = Share; });
            }
            else if (Tab === 'Drive')
            {
                Orbit.Aim(CameraPresets.Stage, 1200);
                WirePills(Page.querySelector('#CfgModes'), () => Condition.Mode, (Mode) => { Condition.Mode = Mode; Train.SetStyle(Mode === 'Tow' ? 'Comfort' : Mode === 'Tour' ? 'Comfort' : Mode); Toast(`${Mode} mode`); });
                Page.querySelector('#CfgDemo').addEventListener('click', (Press) =>
                {
                    Train.Demo = !Train.Demo;
                    Press.target.textContent = Train.Demo ? 'Stop demo' : 'Start demo drive';
                    Toast(Train.Demo ? 'Demo drive' : 'Demo stopped');
                });
            }
            else if (Tab === 'Lights')
            {
                Orbit.Aim(CameraPresets.Lamps, 1200);
                WirePills(Page.querySelector('#CfgBeams'), () => Lamps?.State.Beam ?? 'Off', (Beam) => Lamps?.Set({ Beam }));
                Page.querySelectorAll('[data-lamp]').forEach((Button) =>
                {
                    const Lamp = Button.dataset.lamp;
                    Button.classList.toggle('On', Boolean(Lamps?.State[Lamp]));
                    Button.addEventListener('click', () => { Lamps?.Set({ [Lamp]: !(Lamps?.State[Lamp]) }); Button.classList.toggle('On', Boolean(Lamps?.State[Lamp])); });
                });
            }
            else if (Tab === 'Climate')
            {
                Orbit.Aim(CameraPresets.Stage, 1200);
                const RefreshTemps = () => { Page.querySelector('#CfgTemp0').innerHTML = `${Condition.Temps[0].toFixed(1)}<em>°</em>`; Page.querySelector('#CfgTemp1').innerHTML = `${Condition.Temps[1].toFixed(1)}<em>°</em>`; };
                Page.querySelectorAll('[data-zone]').forEach((Button) => Button.addEventListener('click', () =>
                {
                    const Zone = Number(Button.dataset.zone);
                    Condition.Temps[Zone] = THREE.MathUtils.clamp(Condition.Temps[Zone] + Number(Button.dataset.step), 16, 28);
                    RefreshTemps();
                }));
                BindSlider(Page.querySelector('#CfgFan'), () => Condition.Fan / 7, (Share) => { Condition.Fan = Math.round(Share * 7); });
            }
            else if (Tab === 'Seats')
            {
                Page.querySelectorAll('[data-seat]').forEach((Button) => Button.addEventListener('click', () =>
                {
                    const Seat = Number(Button.dataset.seat);
                    Condition.SeatHeat[Seat] = THREE.MathUtils.clamp(Condition.SeatHeat[Seat] + Number(Button.dataset.step), 0, 3);
                    Page.querySelector(`#CfgSeat${Seat}`).textContent = Condition.SeatHeat[Seat];
                }));
            }
            else if (Tab === 'Tyres')
            {
                Orbit.Aim(CameraPresets.TopXray, 1400);
                RefreshTyres(); RefreshPicked();
                Page.querySelectorAll('[data-preset]').forEach((Button) => Button.addEventListener('click', () =>
                {
                    Condition.Pressures = Condition.Pressures.map(() => Number(Button.dataset.preset));
                    RefreshTyres(); RefreshPicked();
                    Toast(`Pressures set to ${Number(Button.dataset.preset).toFixed(1)} bar`);
                }));
                Page.querySelectorAll('[data-psi]').forEach((Button) => Button.addEventListener('click', () =>
                {
                    Condition.Pressures[Condition.Picked] = Math.round(THREE.MathUtils.clamp(Condition.Pressures[Condition.Picked] + Number(Button.dataset.psi), 1.8, 3.2) * 100) / 100;
                    RefreshTyres(); RefreshPicked();
                }));
            }
            // X-ray engages on the hardware tabs; the painted car carries the rest. Top views pin the turntable level.
            Condition.XrayGoal = (Tab === 'Chassis' || Tab === 'Tyres') ? 1 : 0;
            Condition.SpinHold = Tab === 'Chassis' || Tab === 'Tyres' || Tab === 'Lights';
        };
        El.querySelector('.CfgRail').addEventListener('click', (Press) =>
        {
            const Button = Press.target.closest('[data-tab]');
            if (Button) Show(Button.dataset.tab);
        });
        Show('Overview');
        El.ShowTab = Show;
        El.Refresh = () =>
        {
            const Speed = Page.querySelector('#CfgSpeed');
            if (Speed) Speed.innerHTML = `${Math.round(Condition.Speed)}<em> km/h</em>`;
            const Range = Page.querySelector('#CfgRange');
            if (Range) Range.innerHTML = `${Math.round(Condition.Range)}<em> km</em>`;
            const Pitch = Page.querySelector('#IncPitch');
            if (Pitch) { Pitch.innerHTML = `${Condition.Pitch.toFixed(0)}<em>°</em>`; Page.querySelector('#IncRoll').innerHTML = `${Condition.Roll.toFixed(0)}<em>°</em>`;
                Page.querySelector('#IncLine').style.transform = `rotate(${Condition.Roll * 1.6}deg) translateY(${Condition.Pitch * -3}px)`; }
            const Ds = Page.querySelector('#CfgDriveSpeed');
            if (Ds) { Ds.textContent = `${Math.round(Condition.Speed)} km/h`; Page.querySelector('#CfgRpm').textContent = `${Math.round(Motion.Rpm)} rpm`; Page.querySelector('#CfgGear').textContent = Motion.GearLabel ?? 'P'; }
        };
        El.addEventListener('click', (Press) =>
        {
            const Tog = Press.target.closest('[data-tog]');
            if (Tog?.dataset.tog === 'xray') { Condition.XrayGoal = Condition.XrayGoal ? 0 : 1; Tog.classList.toggle('On', Boolean(Condition.XrayGoal)); }
            if (Tog?.dataset.tog === 'turn') { Condition.Turntable = !Condition.Turntable; Tog.classList.toggle('On', Condition.Turntable); }
        });
        return El;
    },
    Open(El) { Orbit.Drift = 0; El.ShowTab?.(El.querySelector('.CfgRail button.On')?.dataset.tab ?? 'Overview'); },
    Close() { Condition.XrayGoal = 0; Condition.SpinHold = false; Condition.PitchGoal = 0; Condition.RollGoal = 0; Orbit.Drift = 0.02; },
    Step(El) { El.Refresh?.(); },
});

//------------------------------------------------------------------------------------------------------------------------
//                                                    PAINT
//------------------------------------------------------------------------------------------------------------------------

RegisterApp({
    Id: 'Paint', Name: 'Paint studio', Icon: 'Paint', Tint: ['#ff7a1a', '#7a2a0a'], Stage: true,
    Blurb: 'Colour, finish and a slow turntable',
    Build()
    {
        const El = AppShell(this, `
            <div class="PaintWrap">
                <div class="Sheet">
                    <h3>Colour</h3>
                    <div class="SwatchGrid" id="PaintSwatches"></div>
                    <h3>Finish</h3>
                    <div class="Pills" id="PaintFinish"><button data-pill="Gloss" class="On">Gloss</button><button data-pill="Metallic">Metallic</button><button data-pill="Matte">Matte</button></div>
                    <div class="KeyRow" style="margin-top:16px"><button class="Key Accent" id="PaintSave">Save this build</button></div>
                </div>
                <div class="PaintHint">Live on the stage · drag the car to orbit</div>
            </div>`);
        const Swatches = El.querySelector('#PaintSwatches');
        const Refresh = () =>
        {
            Swatches.replaceChildren(...PaintTones.map(([Name, Tone]) =>
            {
                const Key = document.createElement('button');
                Key.className = 'Swatch' + (Tone === Condition.Paint ? ' On' : '');
                Key.style.background = `linear-gradient(150deg, ${Tone}, ${new THREE.Color(Tone).multiplyScalar(0.45).getStyle()})`;
                Key.innerHTML = `<small>${Name}</small>`;
                Key.addEventListener('click', () => { Condition.Paint = Tone; ApplyPaint(); Refresh(); });
                return Key;
            }));
        };
        WirePills(El.querySelector('#PaintFinish'), () => Condition.Finish, (Name) => { Condition.Finish = Name; ApplyPaint(); });
        El.querySelector('#PaintSave').addEventListener('click', () =>
        {
            const Name = PaintTones.find(([, Tone]) => Tone === Condition.Paint)?.[0] ?? 'Custom';
            Toast(`Build saved · ${Name} ${Condition.Finish.toLowerCase()}`);
            PostToFeed('Your build', `${Name} · ${Condition.Finish}`, Condition.Paint);
        });
        Refresh();
        return El;
    },
    Open() { Condition.SpinHold = true; Orbit.Aim(CameraPresets.Paint, 1300); Orbit.Drift = 0; RepaintBodyGroups(true); },
    Close() { Condition.SpinHold = false; Orbit.Drift = 0.02; RepaintBodyGroups(false); },
});
// 📝 The body facet tags bonnet, roof and tailgate as Plastic and the rear winglet as Default even though they are
//    sheet-metal — so while the studio is open, point those material slots at the paint and leave the black aero
//    (sills, splitters, wheel liners) untouched. Restored on close so the rest of the shell keeps the trim look.
const PaintExtraGroups = [[Family.Plastic, [0.55, 1.05]], [Family.Default, null]];
let SavedBodyGroups = null;
function RepaintBodyGroups(On)
{
    if (!Vehicle?.Body) return;
    const { geometry, material } = Vehicle.Body;
    if (On)
    {
        SavedBodyGroups = [];
        for (const [FamilyId, XRange] of PaintExtraGroups)
        {
            const Slot = Vehicle.Body.userData.Families?.indexOf(FamilyId);
            if (Slot < 0 || Slot == null) continue;
            const Group = geometry.groups[Slot];
            const Before = material[Group.materialIndex];
            if (Before === Finish[Family.BodyCoat]) continue;
            if (XRange)
            {
                const Pos = geometry.attributes.position;
                let MinX = Infinity, MaxX = -Infinity;
                for (let V = Group.start; V < Group.start + Group.count; V++) { const X = Pos.getX(V); if (X < MinX) MinX = X; if (X > MaxX) MaxX = X; }
                if (MaxX - MinX > (XRange[1] - XRange[0]) * 2.2) continue;  // aero trim spans the car — not a panel
            }
            SavedBodyGroups.push([Group.materialIndex, Before]);
            material[Group.materialIndex] = Finish[Family.BodyCoat];
        }
    }
    else if (SavedBodyGroups)
    {
        for (const [Index, Before] of SavedBodyGroups) material[Index] = Before;
        SavedBodyGroups = null;
    }
}
function ApplyPaint()
{
    const Coat = Finish[Family.BodyCoat];
    Coat.color.set(Condition.Paint);
    // 📝 Keep gloss sheen low enough that horizontal panels read as colour, not a blown-out white streak.
    Coat.roughness = Condition.Finish === 'Matte' ? 0.62 : Condition.Finish === 'Metallic' ? 0.38 : 0.42;
    Coat.metalness = Condition.Finish === 'Metallic' ? 0.6 : 0.28;
    Coat.clearcoat = Condition.Finish === 'Matte' ? 0.15 : 0.55;
    Coat.clearcoatRoughness = Condition.Finish === 'Matte' ? 0.4 : 0.35;
    Coat.envMapIntensity = Condition.Finish === 'Metallic' ? 1 : 0.7;
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    NAVIGATION
//------------------------------------------------------------------------------------------------------------------------

const NavSpots = [
    { Name: 'The Lookout',  Road: 'Dune Ridge drive', Km: 8.4,  Turn: 'right' },
    { Name: 'Marina gate',  Road: 'Lakeside promenade', Km: 3.6, Turn: 'left' },
    { Name: 'Charging hub', Road: 'Harbour Road',     Km: 2.2,  Turn: 'straight' },
    { Name: 'Home',         Road: 'Acacia avenue',    Km: 12.8, Turn: 'right' },
];
RegisterApp({
    Id: 'Navigate', Name: 'Navigation', Icon: 'Navigate', Tint: ['#58c8ff', '#144a7a'],
    Blurb: 'Night map · live route',
    Build()
    {
        const El = AppShell(this, `
            <div class="NavWrap">
                <div class="NavSide">
                    <div class="NavSearch">${Svg('Navigate')}<input placeholder="Where to?" id="NavFind"></div>
                    <div id="NavList"></div>
                </div>
                <div class="NavMap"><canvas id="NavCanvas" width="1120" height="740"></canvas>
                    <div class="NavEta"><div><b id="NavEtaTime">—</b><small>arrival</small></div><div><b id="NavEtaKm">—</b><small>remaining</small></div></div>
                </div>
            </div>`);
        const List = El.querySelector('#NavList');
        const Route = { To: NavSpots[0], Progress: 0.12 };
        const Refresh = () =>
        {
            List.replaceChildren(...NavSpots.map((Spot) =>
            {
                const Card = document.createElement('button');
                Card.className = 'NavCard' + (Spot === Route.To ? ' On' : '');
                Card.innerHTML = `<span class="Turn">${Svg('Navigate')}</span><div><b>${Spot.Name}</b><small>${Spot.Road}</small></div><em>${Spot.Km.toFixed(1)} km</em>`;
                Card.addEventListener('click', () => { Route.To = Spot; Route.Progress = 0; Refresh(); Toast(`Routing to ${Spot.Name}`); });
                return Card;
            }));
        };
        Refresh();
        const Ctx = El.querySelector('#NavCanvas').getContext('2d');
        // Seeded block city.
        let Seed = 7;
        const Rand = () => (Seed = (Seed * 16807) % 2147483647) / 2147483647;
        const Streets = [];
        for (let X = 60; X < 1080; X += 90 + Rand() * 60) Streets.push({ V: true, At: X });
        for (let Y = 50; Y < 720; Y += 80 + Rand() * 55) Streets.push({ V: false, At: Y });
        El.Step = (Delta) =>
        {
            Route.Progress = Math.min(1, Route.Progress + Delta * 0.008);
            const W = 1120, H = 740;
            Ctx.fillStyle = '#070b0f'; Ctx.fillRect(0, 0, W, H);
            Ctx.strokeStyle = 'rgba(88, 200, 255, 0.10)'; Ctx.lineWidth = 10;
            for (const Street of Streets) { Ctx.beginPath(); if (Street.V) { Ctx.moveTo(Street.At, 0); Ctx.lineTo(Street.At, H); } else { Ctx.moveTo(0, Street.At); Ctx.lineTo(W, Street.At); } Ctx.stroke(); }
            Ctx.strokeStyle = 'rgba(88, 200, 255, 0.05)'; Ctx.lineWidth = 26;
            for (const Street of Streets) { Ctx.beginPath(); if (Street.V) { Ctx.moveTo(Street.At, 0); Ctx.lineTo(Street.At, H); } else { Ctx.moveTo(0, Street.At); Ctx.lineTo(W, Street.At); } Ctx.stroke(); }
            // River.
            Ctx.beginPath(); Ctx.moveTo(0, 600); Ctx.bezierCurveTo(300, 540, 620, 660, 1120, 560);
            Ctx.strokeStyle = 'rgba(40, 90, 130, 0.5)'; Ctx.lineWidth = 44; Ctx.stroke();
            // Route: from bottom-left to the destination pin, bent by a mid corner.
            const Dest = { x: 240 + NavSpots.indexOf(Route.To) * 220, y: 150 + (NavSpots.indexOf(Route.To) % 2) * 160 };
            const Path = [[120, 640], [120, 420], [Dest.x * 0.6, 420], [Dest.x * 0.6, Dest.y + 60], [Dest.x, Dest.y + 60], [Dest.x, Dest.y]];
            const Lengths = Path.slice(1).map((P, Index) => Math.hypot(P[0] - Path[Index][0], P[1] - Path[Index][1]));
            const Total = Lengths.reduce((A, B) => A + B, 0);
            Ctx.beginPath(); Ctx.moveTo(...Path[0]);
            for (const P of Path.slice(1)) Ctx.lineTo(...P);
            Ctx.strokeStyle = 'rgba(88, 200, 255, 0.25)'; Ctx.lineWidth = 9; Ctx.lineJoin = 'round'; Ctx.stroke();
            // Travelled part.
            let Left = Total * Route.Progress;
            Ctx.beginPath(); Ctx.moveTo(...Path[0]);
            let CarAt = [...Path[0]], Heading = 0;
            for (let Leg = 0; Leg < Lengths.length; Leg++)
            {
                const From = Path[Leg], To = Path[Leg + 1], Take = Math.min(Left, Lengths[Leg]);
                const Share = Lengths[Leg] ? Take / Lengths[Leg] : 0;
                CarAt = [From[0] + (To[0] - From[0]) * Share, From[1] + (To[1] - From[1]) * Share];
                Heading = Math.atan2(To[1] - From[1], To[0] - From[0]);
                Ctx.lineTo(...CarAt);
                Left -= Take;
                if (Left <= 0) break;
            }
            Ctx.strokeStyle = '#58c8ff'; Ctx.lineWidth = 9; Ctx.stroke();
            // Pins.
            NavSpots.forEach((Spot, Index) =>
            {
                const At = { x: 240 + Index * 220, y: 150 + (Index % 2) * 160 };
                Ctx.beginPath(); Ctx.arc(At.x, At.y, Spot === Route.To ? 11 : 6, 0, TAU);
                Ctx.fillStyle = Spot === Route.To ? '#4dff88' : 'rgba(88, 200, 255, 0.5)'; Ctx.fill();
            });
            // Car dot.
            Ctx.save(); Ctx.translate(...CarAt); Ctx.rotate(Heading);
            Ctx.beginPath(); Ctx.moveTo(14, 0); Ctx.lineTo(-9, 8); Ctx.lineTo(-4, 0); Ctx.lineTo(-9, -8); Ctx.closePath();
            Ctx.fillStyle = '#fff'; Ctx.shadowColor = '#58c8ff'; Ctx.shadowBlur = 16; Ctx.fill(); Ctx.restore();
            // ETA.
            const LeftKm = Route.To.Km * (1 - Route.Progress);
            const Minutes = Math.max(1, Math.round(LeftKm / 38 * 60));
            const At = new Date(Date.now() + Minutes * 60000);
            El.querySelector('#NavEtaTime').textContent = Route.Progress >= 1 ? 'Arrived' : `${String(At.getHours()).padStart(2, '0')}:${String(At.getMinutes()).padStart(2, '0')}`;
            El.querySelector('#NavEtaKm').textContent = Route.Progress >= 1 ? Route.To.Name : `${LeftKm.toFixed(1)} km`;
        };
        return El;
    },
    Open(El) { Orbit.Aim(CameraPresets.Home, 1000); },
    Step(El, Delta) { El.Step?.(Delta); },
});

//------------------------------------------------------------------------------------------------------------------------
//                                                    FEED (magazine)
//------------------------------------------------------------------------------------------------------------------------

const FeedPosts = [
    { Tag: 'Garage', Title: 'The x-ray garage: seeing through your car', Teaser: 'Tonight’s hologram view, explained by the people who built it.', Tint: ['#35f2d8', '#0a4a40'], Art: 'xray',
      Body: ['Every Avenue ships with a full hologram of the drivetrain under the paint. The teal lines trace the body’s feature edges; the green block is the engine, the slab beneath the floor is the battery, and the amber shafts carry torque to the rear axle.', 'Engineers tuned the view to read at a glance at 70 km/h: nothing flashes, nothing pulses faster than once a second, and the edges never fight the road for your attention.', 'Open the Configurator and tap Chassis — the car in your driveway turns to glass while the hardware glows through.'] },
    { Tag: 'Trip', Title: 'Night drive to the dunes', Teaser: '480 km, one charge stop, and a sky full of rings.', Tint: ['#a98cff', '#3a2a6a'], Art: 'dune',
      Body: ['We left at dusk with 96% and a thermos. The route planner threaded two chargers; we needed one.', 'Past the ridge the sky opened and the car went quiet — 118 km/h on glide, the lake a black mirror.', 'Range anxiety is a design problem. The widget on the home screen never let it start.'] },
    { Tag: 'Charge', Title: 'The 11 kW overnight curve, charted', Teaser: 'Why the last 8% takes an hour — and why that is fine.', Tint: ['#4dff88', '#14532a'], Art: 'dune',
      Body: ['Every charging curve looks like a mountain slope: quick at the base, gentle at the summit. Ours holds 11 kW to 80% and then strolls.', 'The widget counts down in plain words, because "4 h 10 m to full" is all anyone actually needs.'] },
    { Tag: 'Design', Title: 'Drawing a truck with a ruler', Teaser: 'The studio on flat planes, honest lighting and one teal ring.', Tint: ['#58c8ff', '#144a7a'], Art: 'xray',
      Body: ['Flat panels are not a limitation; they are a promise. Light reads honestly on a plane, and the stage in your garage proves it every night.', 'The ring under the car is the only ornament we allow ourselves.'] },
    { Tag: 'Update', Title: 'Avenue 2.4: daydream, folders, and a kinder lock screen', Teaser: 'The over-the-air notes worth reading.', Tint: ['#ff7a1a', '#6a2a0a'], Art: 'ring',
      Body: ['Daydream turns the parked car into a slow planetarium. Folders clean up the drawer. The lock screen learned two shortcuts: flash the lamps, pre-condition the cabin.', 'Also: the inclinometer now reports pitch and roll to a tenth of a degree, and the paint studio keeps its builds in your feed.'] },
];
function PostToFeed(Tag, Title, Tone)
{
    FeedPosts.unshift({ Tag, Title, Teaser: 'Saved in the paint studio.', Tint: [Tone, '#101214'], Art: 'build', Body: [`Your ${Title} build, saved from the paint studio. It waits in the garage for the morning.`] });
    const Feed = Apps.find((App) => App.Id === 'Feed');
    const Live = Running.find((Run) => Run.App === Feed);
    if (Live) { const Fresh = Feed.Build(); AppHost.replaceChild(Fresh, Live.El); Live.El = Fresh; if (Condition.App === 'Feed') Fresh.classList.add('On'); }
}
function PaintFeedCover(Canvas, Post)
{
    const Pen = Canvas.getContext('2d');
    const W = Canvas.width = 640, H = Canvas.height = 420;
    const Back = Pen.createLinearGradient(0, 0, W, H);
    Back.addColorStop(0, Post.Tint[0]); Back.addColorStop(1, Post.Tint[1]);
    Pen.fillStyle = Back; Pen.fillRect(0, 0, W, H);
    Pen.strokeStyle = 'rgba(255,255,255,0.5)'; Pen.lineWidth = 1.4;
    if (Post.Art === 'xray')
    {
        for (let Row = 0; Row < 9; Row++) { Pen.beginPath(); Pen.moveTo(60, 300 - Row * 12); Pen.lineTo(580, 260 - Row * 12); Pen.stroke(); }
        Pen.strokeRect(220, 190, 200, 90);
        Pen.beginPath(); Pen.arc(180, 300, 34, 0, TAU); Pen.arc(470, 300, 34, 0, TAU); Pen.stroke();
    }
    else if (Post.Art === 'dune')
    {
        Pen.beginPath(); Pen.arc(430, 160, 74, 0, TAU); Pen.stroke();
        Pen.beginPath(); Pen.ellipse(430, 160, 130, 34, -0.4, 0, TAU); Pen.stroke();
        for (let Row = 0; Row < 5; Row++) { Pen.beginPath(); Pen.moveTo(0, 300 + Row * 22); Pen.bezierCurveTo(200, 260 + Row * 22, 420, 340 + Row * 22, 640, 290 + Row * 22); Pen.stroke(); }
    }
    else if (Post.Art === 'ring')
    {
        for (let Ring = 0; Ring < 7; Ring++) { Pen.beginPath(); Pen.arc(320, 210, 30 + Ring * 26, 0, TAU); Pen.globalAlpha = 0.9 - Ring * 0.12; Pen.stroke(); }
        Pen.globalAlpha = 1;
    }
    else
    {
        Pen.fillStyle = Post.Tint[0]; Pen.fillRect(0, 240, W, 180);
        Pen.fillStyle = 'rgba(255,255,255,0.75)'; Pen.font = '600 120px "DM Sans", sans-serif'; Pen.fillText('Aa', 250, 200);
    }
}
RegisterApp({
    Id: 'Feed', Name: 'Feed', Icon: 'Feed', Tint: ['#a98cff', '#3a2a6a'],
    Blurb: 'The owner’s magazine',
    Build()
    {
        const El = AppShell(this, `<div class="FeedGrid" id="FeedGrid"></div>`);
        const Grid = El.querySelector('#FeedGrid');
        Grid.replaceChildren(...FeedPosts.map((Post, Index) =>
        {
            const Card = document.createElement('button');
            Card.className = 'FeedCard' + (Index === 0 ? ' Hero' : '');
            Card.innerHTML = `<canvas></canvas><span class="Cap"><small>${Post.Tag}</small><b>${Post.Title}</b><span>${Post.Teaser}</span></span>`;
            PaintFeedCover(Card.querySelector('canvas'), Post);
            Card.addEventListener('click', () =>
            {
                const Reader = document.createElement('div');
                Reader.className = 'Reader';
                Reader.innerHTML = `<button class="CloseReader">${Svg('Close')}</button><div class="Meta">${Post.Tag}</div><h2>${Post.Title}</h2>${Post.Body.map((Para) => `<p>${Para}</p>`).join('')}`;
                Reader.querySelector('.CloseReader').addEventListener('click', () => Reader.remove());
                El.append(Reader);
            });
            return Card;
        }));
        return El;
    },
});

//------------------------------------------------------------------------------------------------------------------------
//                                                    MESSAGES
//------------------------------------------------------------------------------------------------------------------------

const Threads = [
    { Name: 'Kestrel', Tint: ['#a98cff', '#5a3a9a'], Last: 'Coffee at the lookout in 20?', Msgs: [
        ['them', 'Route’s clear tonight, no rain till late', '21:48'], ['them', 'Coffee at the lookout in 20?', '21:49']] },
    { Name: 'Orca', Tint: ['#58c8ff', '#144a7a'], Last: 'Charging hub is free now', Msgs: [
        ['me', 'Any stalls at Harbour Road?', '19:02'], ['them', 'Charging hub is free now', '19:04'], ['me', 'On my way', '19:05']] },
    { Name: 'Service', Tint: ['#4dff88', '#1f7a58'], Last: 'Tyre rotation due in 1,200 km', Msgs: [
        ['them', 'Tyre rotation due in 1,200 km', 'Tue'], ['them', 'Book from the car when it suits you', 'Tue']] },
];
const Replies = ['On my way.', 'Give me ten minutes.', 'Perfect, see you there.', 'Routing now — 12 minutes out.', 'Haha. Yes.'];
RegisterApp({
    Id: 'Messages', Name: 'Messages', Icon: 'Messages', Tint: ['#4dff88', '#14532a'],
    Blurb: 'Threads, read out loud while you drive',
    Build()
    {
        const El = AppShell(this, `
            <div class="MsgWrap">
                <div class="Threads" id="Threads"></div>
                <div class="Convo">
                    <div class="ConvoHead" id="ConvoHead"></div>
                    <div class="Bubbles" id="Bubbles"></div>
                    <div class="Composer"><input id="MsgInput" placeholder="Message…" autocomplete="off"><button id="MsgSend">${Svg('Send')}</button></div>
                </div>
            </div>`);
        let Open = Threads[0];
        const List = El.querySelector('#Threads');
        const ShowThreads = () =>
        {
            List.replaceChildren(...Threads.map((Thread) =>
            {
                const Row = document.createElement('button');
                Row.className = 'Thread' + (Thread === Open ? ' On' : '');
                Row.style.setProperty('--TintA', Thread.Tint[0]);
                Row.style.setProperty('--TintB', Thread.Tint[1]);
                Row.innerHTML = `<span class="Face">${Thread.Name[0]}</span><div><b>${Thread.Name}</b><small>${Thread.Last}</small></div>${Thread.Unread ? '<i class="Unread"></i>' : ''}`;
                Row.addEventListener('click', () => { Open = Thread; Thread.Unread = false; Condition.Unread = Threads.filter((Each) => Each.Unread).length; ShowThreads(); ShowConvo(); RefreshIcons(); });
                return Row;
            }));
        };
        const ShowConvo = () =>
        {
            El.querySelector('#ConvoHead').innerHTML = `<div><b>${Open.Name}</b><small>online</small></div>`;
            const Box = El.querySelector('#Bubbles');
            Box.replaceChildren(...Open.Msgs.map(([Who, Text, At]) =>
            {
                const Bubble = document.createElement('div');
                Bubble.className = `Bubble ${Who === 'me' ? 'Me' : 'Them'}`;
                Bubble.innerHTML = `${Text}<time>${At}</time>`;
                return Bubble;
            }));
            Box.scrollTop = Box.scrollHeight;
        };
        const Send = () =>
        {
            const Input = El.querySelector('#MsgInput');
            const Text = Input.value.trim();
            if (!Text) return;
            Input.value = '';
            Open.Msgs.push(['me', Text, ClockText()]);
            Open.Last = Text;
            ShowThreads(); ShowConvo();
            setTimeout(() =>
            {
                const Reply = Replies[Math.floor(Math.random() * Replies.length)];
                Open.Msgs.push(['them', Reply, ClockText()]);
                Open.Last = Reply;
                ShowThreads(); ShowConvo();
                Toast(`${Open.Name}: ${Reply}`);
            }, 1400);
        };
        El.querySelector('#MsgSend').addEventListener('click', Send);
        El.querySelector('#MsgInput').addEventListener('keydown', (Press) => { if (Press.key === 'Enter') Send(); });
        ShowThreads(); ShowConvo();
        El.RefreshThreads = ShowThreads;
        return El;
    },
    Open(El) { Condition.Unread = 0; Threads.forEach((Thread) => Thread.Unread = false); El.RefreshThreads?.(); RefreshIcons(); },
});

//------------------------------------------------------------------------------------------------------------------------
//                                                    PLAY STORE (installs land on the home grid)
//------------------------------------------------------------------------------------------------------------------------

const Installing = [];           // [{Item, Key, Bar, Share}] — progressed per frame so slow GPUs can't starve it
const StoreApps = [
    { Id: 'Dashcam',  Name: 'Dashcam+',  Icon: 'Dashcam',  Tint: ['#ff6a8a', '#6a1a2a'], Blurb: 'Rolling cabin + road record', Stars: '4.6 ★ · 12 MB' },
    { Id: 'LapTimer', Name: 'Lap timer', Icon: 'LapTimer', Tint: ['#58c8ff', '#144a7a'], Blurb: 'Sector splits on the stage',   Stars: '4.8 ★ · 6 MB' },
    { Id: 'CampMode', Name: 'Camp mode', Icon: 'CampMode', Tint: ['#b6f25a', '#3a5a10'], Blurb: 'Flat floor, warm lights',     Stars: '4.9 ★ · 3 MB' },
    { Id: 'Sentry',   Name: 'Sentry',    Icon: 'Sentry',   Tint: ['#a98cff', '#3a2a6a'], Blurb: 'Watch the parked car',        Stars: '4.4 ★ · 9 MB' },
];
RegisterApp({
    Id: 'Store', Name: 'Play Store', Icon: 'Store', Tint: ['#58c8ff', '#0a3a5a'],
    Blurb: 'Apps for the car',
    Build()
    {
        const El = AppShell(this, `
            <div class="StoreHero"><canvas id="StoreCanvas"></canvas><div class="Cap"><small>Featured</small><b>Camp mode · sleep in the dunes</b></div></div>
            <h3>Recommended for your garage</h3>
            <div id="StoreList"></div>`);
        PaintFeedCover(El.querySelector('#StoreCanvas'), { Tint: ['#1a5a40', '#061a12'], Art: 'dune' });
        const List = El.querySelector('#StoreList');
        List.replaceChildren(...StoreApps.map((Item) =>
        {
            const Row = document.createElement('div');
            Row.className = 'StoreRow';
            Row.style.setProperty('--TintA', Item.Tint[0]);
            Row.style.setProperty('--TintB', Item.Tint[1]);
            const Installed = Apps.some((App) => App.Id === Item.Id);
            Row.innerHTML = `<span class="Tile">${Svg(Item.Icon)}</span><div><b>${Item.Name}</b><small>${Item.Blurb}</small><small class="Star">${Item.Stars}</small></div>
                             <button class="Install${Installed ? ' Done' : ''}">${Installed ? 'Open' : 'Install'}</button>`;
            const Key = Row.querySelector('.Install');
            Key.addEventListener('click', () =>
            {
                if (Key.classList.contains('Done')) { OpenApp(Item.Id); return; }
                if (Key.dataset.busy) return;
                Key.dataset.busy = '1';
                Key.innerHTML = '<i></i>';
                Installing.push({ Item, Key, Bar: Key.querySelector('i'), Share: 0 });
            });
            return Row;
        }));
        return El;
    },
    Step(El, Delta)
    {
        for (const Job of [...Installing])
        {
            Job.Share += Delta * 0.85;
            Job.Bar.style.width = `${Math.min(1, Job.Share) * 100}%`;
            if (Job.Share >= 1)
            {
                Installing.splice(Installing.indexOf(Job), 1);
                InstallStoreApp(Job.Item);
                Job.Key.classList.add('Done');
                Job.Key.textContent = 'Open';
                Toast(`${Job.Item.Name} installed · on your home screen`);
            }
        }
    },
});
function InstallStoreApp(Item)
{
    RegisterApp({
        ...Item, Home: true,
        Build()
        {
            const El = AppShell(this, `
                <div class="Sheet"><h2 style="margin:0 0 6px;font-weight:400;font-size:28px">${this.Name}</h2>
                <p class="Lead">${this.Blurb}. Fresh from the Play Store — this build of the prototype opens a preview page.</p>
                <div class="KeyRow"><button class="Key Accent" id="StoreThanks">Got it</button></div></div>`);
            El.querySelector('#StoreThanks').addEventListener('click', GoHome);
            return El;
        },
    });
    RefreshIcons();
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    GAME CENTRE (playable Valet)
//------------------------------------------------------------------------------------------------------------------------

RegisterApp({
    Id: 'Games', Name: 'Game Centre', Icon: 'Games', Tint: ['#ff6a8a', '#4a1020'],
    Blurb: 'For charging stops',
    Build()
    {
        const El = AppShell(this, `
            <div id="GameMenu">
                <div class="GameGrid">
                    <button class="GameCard Big" id="PlayValet"><canvas></canvas><span class="Cap"><span><b>Valet</b><small>Thread the cones, kiss the bay. Keys: W A S D</small></span><span class="Play">Play</span></span></button>
                    <button class="GameCard" data-soon><canvas></canvas><span class="Cap"><span><b>Ridge rally</b><small>Soon</small></span></span></button>
                    <button class="GameCard" data-soon><canvas></canvas><span class="Cap"><span><b>Charge quest</b><small>Soon</small></span></span></button>
                </div>
            </div>
            <div id="ValetStage" hidden>
                <div class="ValetStage"><canvas id="ValetCanvas" width="1080" height="560"></canvas>
                    <div class="ValetHud"><span>Time <b id="ValetTime">0.0</b></span><span>Faults <b id="ValetFaults">0</b></span><span>Level <b id="ValetLevel">1</b></span><span id="ValetMsg">Park fully inside the teal bay</span></div>
                </div>
                <div class="KeyRow" style="margin-top:12px"><button class="Key" id="ValetRestart">Restart</button><button class="Key" id="ValetNext">Next level</button><button class="Key" id="ValetBack">All games</button></div>
            </div>`);
        El.querySelectorAll('.GameCard canvas').forEach((Canvas, Index) => PaintFeedCover(Canvas, { Tint: [['#ff6a8a', '#2a0a14'], ['#35f2d8', '#062a24'], ['#a98cff', '#140a2a']][Index], Art: ['ring', 'xray', 'dune'][Index] }));
        const Valet = {
            Level: 1, On: false, T: 0, Faults: 0, Hold: 0,
            Car: { x: 140, y: 430, a: -0.5, v: 0 },
            Keys: {},
            Levels: [
                { Bay: [800, 120, 150, 90], Cones: [[420, 300], [520, 240], [620, 300], [520, 380]] },
                { Bay: [880, 380, 150, 84], Cones: [[380, 180], [520, 260], [660, 180], [520, 420], [760, 300]] },
                { Bay: [140, 110, 150, 84], Cones: [[300, 240], [470, 160], [640, 240], [470, 340], [810, 160], [810, 320]] },
            ],
        };
        const Stage = El.querySelector('#ValetStage'), Menu = El.querySelector('#GameMenu');
        El.querySelector('#PlayValet').addEventListener('click', () => { Menu.hidden = true; Stage.hidden = false; Valet.Level = 1; ValetRestart(); });
        El.querySelector('#ValetBack').addEventListener('click', () => { Menu.hidden = false; Stage.hidden = true; });
        El.querySelector('#ValetRestart').addEventListener('click', () => ValetRestart());
        El.querySelector('#ValetNext').addEventListener('click', () => { Valet.Level = (Valet.Level % 3) + 1; ValetRestart(); });
        const ValetRestart = () =>
        {
            Valet.Car = { x: 140, y: 430, a: -0.5, v: 0 };
            Valet.T = 0; Valet.Faults = 0; Valet.Hold = 0;
            El.querySelector('#ValetLevel').textContent = Valet.Level;
            El.querySelector('#ValetMsg').textContent = 'Park fully inside the teal bay';
        };
        const Down = (Press) => { Valet.Keys[Press.key.toLowerCase()] = true; };
        const Up = (Press) => { Valet.Keys[Press.key.toLowerCase()] = false; };
        window.addEventListener('keydown', Down);
        window.addEventListener('keyup', Up);
        const Ctx = El.querySelector('#ValetCanvas').getContext('2d');
        El.Step = (Delta) =>
        {
            if (Stage.hidden || Condition.App !== 'Games') return;
            const Car = Valet.Car;
            Valet.T += Delta;
            const Throttle = (Valet.Keys.w || Valet.Keys.arrowup ? 1 : 0) - (Valet.Keys.s || Valet.Keys.arrowdown ? 0.7 : 0);
            const Steer = (Valet.Keys.d || Valet.Keys.arrowright ? 1 : 0) - (Valet.Keys.a || Valet.Keys.arrowleft ? 1 : 0);
            Car.v += (Throttle * 240 - Car.v * 1.4) * Delta;
            Car.v = THREE.MathUtils.clamp(Car.v, -110, 220);
            Car.a += Steer * Delta * 2.4 * Math.sign(Car.v || 1) * Math.min(1, Math.abs(Car.v) / 60);
            Car.x += Math.cos(Car.a) * Car.v * Delta;
            Car.y += Math.sin(Car.a) * Car.v * Delta;
            Car.x = THREE.MathUtils.clamp(Car.x, 30, 1050);
            Car.y = THREE.MathUtils.clamp(Car.y, 30, 530);
            const Level = Valet.Levels[Valet.Level - 1];
            // Cones: circle vs car (point radius approximation).
            for (const [Cx, Cy] of Level.Cones)
                if (Math.hypot(Car.x - Cx, Car.y - Cy) < 34)
                {
                    Valet.Faults++;
                    El.querySelector('#ValetFaults').textContent = Valet.Faults;
                    El.querySelector('#ValetMsg').textContent = 'Cone! Back to the start.';
                    Car.x = 140; Car.y = 430; Car.a = -0.5; Car.v = 0;
                    break;
                }
            const [Bx, By, Bw, Bh] = Level.Bay;
            const Inside = Car.x > Bx + 20 && Car.x < Bx + Bw - 20 && Car.y > By + 16 && Car.y < By + Bh - 16 && Math.abs(Car.v) < 8;
            Valet.Hold = Inside ? Valet.Hold + Delta : 0;
            if (Valet.Hold > 1.1)
            {
                El.querySelector('#ValetMsg').textContent = `Parked in ${Valet.T.toFixed(1)} s · ${Valet.Faults} faults — next level?`;
                Valet.Hold = -9999;
                Toast(`Valet level ${Valet.Level} clear · ${Valet.T.toFixed(1)} s`);
            }
            El.querySelector('#ValetTime').textContent = Valet.T.toFixed(1);
            // Draw.
            const W = 1080, H = 560;
            Ctx.fillStyle = '#0a0e12'; Ctx.fillRect(0, 0, W, H);
            Ctx.strokeStyle = 'rgba(88,200,255,0.07)'; Ctx.lineWidth = 1;
            for (let X = 0; X < W; X += 60) { Ctx.beginPath(); Ctx.moveTo(X, 0); Ctx.lineTo(X, H); Ctx.stroke(); }
            for (let Y = 0; Y < H; Y += 60) { Ctx.beginPath(); Ctx.moveTo(0, Y); Ctx.lineTo(W, Y); Ctx.stroke(); }
            Ctx.strokeStyle = '#35f2d8'; Ctx.lineWidth = 3; Ctx.setLineDash([12, 9]); Ctx.strokeRect(...Level.Bay); Ctx.setLineDash([]);
            Ctx.fillStyle = 'rgba(53,242,216,0.08)'; Ctx.fillRect(...Level.Bay);
            for (const [Cx, Cy] of Level.Cones)
            {
                Ctx.beginPath(); Ctx.arc(Cx, Cy, 13, 0, TAU); Ctx.fillStyle = '#ff7a1a'; Ctx.fill();
                Ctx.beginPath(); Ctx.arc(Cx, Cy, 6, 0, TAU); Ctx.fillStyle = '#ffd9b0'; Ctx.fill();
            }
            Ctx.save(); Ctx.translate(Car.x, Car.y); Ctx.rotate(Car.a);
            Ctx.fillStyle = '#35f2d8'; Ctx.shadowColor = '#35f2d8'; Ctx.shadowBlur = 18;
            Ctx.beginPath(); Ctx.roundRect(-26, -13, 52, 26, 9); Ctx.fill();
            Ctx.shadowBlur = 0; Ctx.fillStyle = '#06231c'; Ctx.beginPath(); Ctx.roundRect(2, -9, 14, 18, 4); Ctx.fill();
            Ctx.restore();
        };
        return El;
    },
    Step(El, Delta) { El.Step?.(Delta); },
});

//------------------------------------------------------------------------------------------------------------------------
//                                                    SETTINGS (the HMI itself)
//------------------------------------------------------------------------------------------------------------------------

RegisterApp({
    Id: 'Settings', Name: 'Settings', Icon: 'Settings', Tint: ['#c8ccd4', '#4a5560'],
    Blurb: 'Theme, accent, type size, wallpaper, daydream',
    Build()
    {
        const El = AppShell(this, `
            <div class="SetGrid">
                <div>
                    <h3>Theme</h3>
                    <div class="Pills" id="SetTheme"><button data-pill="Dark" class="On">Dark</button><button data-pill="Light">Light</button></div>
                    <h3>Accent</h3>
                    <div class="Sheet"><div class="AccentRow" id="SetAccent"></div></div>
                    <h3>Font size</h3>
                    <div class="Pills" id="SetFont"><button data-pill="13">Compact</button><button data-pill="14" class="On">Default</button><button data-pill="15.5">Roomy</button></div>
                    <div class="FontDemo">The quick brown fox parks itself. <b>0123456789</b></div>
                </div>
                <div>
                    <h3>Wallpaper</h3>
                    <div class="Pills" id="SetWall"><button data-pill="0" class="On">Studio</button><button data-pill="1">Dusk</button><button data-pill="2">Aurora</button></div>
                    <h3>Daydream screensaver</h3>
                    <div class="Pills" id="SetSaver"><button data-pill="15">15 s</button><button data-pill="30">30 s</button><button data-pill="60" class="On">60 s</button><button data-pill="0">Off</button></div>
                    <h3>Behaviour</h3>
                    <div class="Sheet">
                        <div class="ToggleRow"><span>Animations<small>Zoom-from-icon and transitions</small></span><button class="Toggle On" data-beh="anim"><i></i></button></div>
                        <div class="ToggleRow"><span>Notifications<small>Toasts and shade notes</small></span><button class="Toggle On" data-beh="notes"><i></i></button></div>
                        <div class="ToggleRow"><span>Configurator turntable</span><button class="Toggle On" data-beh="turn"><i></i></button></div>
                    </div>
                    <h3>About</h3>
                    <div class="Sheet AboutTap" id="SetAbout">
                        <div class="Rows">
                            <span>Display</span><b>Avenue · prototype D</b>
                            <span>Vehicle</span><b>ControlVehicle</b>
                            <span>Software</span><b>AvenueOS 2.4.0</b>
                            <span>Build</span><b>AVN-24.11.16-r93</b>
                        </div>
                    </div>
                </div>
            </div>`);
        WirePills(El.querySelector('#SetTheme'), () => Condition.Theme, (Theme) => ApplyTheme(Theme));
        WirePills(El.querySelector('#SetFont'), () => String(Display.style.fontSize.replace('px', '') || 14), (Size) => { Display.style.fontSize = `${Size}px`; });
        WirePills(El.querySelector('#SetWall'), () => String(Condition.Wall), (Index) => ApplyWallpaper(Number(Index)));
        WirePills(El.querySelector('#SetSaver'), () => String(Condition.SaverAfter), (Sec) => { Condition.SaverAfter = Number(Sec); Toast(Number(Sec) ? `Daydream after ${Sec} s` : 'Daydream off'); });
        const Accents = El.querySelector('#SetAccent');
        const RefreshAccents = () =>
        {
            Accents.replaceChildren(...AccentTones.map((Tone, Index) =>
            {
                const Dot = document.createElement('button');
                Dot.className = 'AccentDot' + (Index === Condition.Accent ? ' On' : '');
                Dot.style.background = `linear-gradient(145deg, ${Tone.A}, ${new THREE.Color(Tone.A).multiplyScalar(0.4).getStyle()})`;
                Dot.title = Tone.Name;
                Dot.addEventListener('click', () => ApplyAccent(Index));
                return Dot;
            }));
        };
        El.addEventListener('click', (Press) =>
        {
            const Beh = Press.target.closest('[data-beh]');
            if (!Beh) return;
            const KeyName = Beh.dataset.beh;
            if (KeyName === 'anim') Condition.Animations = !Condition.Animations;
            if (KeyName === 'notes') Condition.Notes = !Condition.Notes;
            if (KeyName === 'turn') Condition.Turntable = !Condition.Turntable;
            Beh.classList.toggle('On', { anim: Condition.Animations, notes: Condition.Notes, turn: Condition.Turntable }[KeyName]);
        });
        let Taps = 0, TapTimer = 0;
        El.querySelector('#SetAbout').addEventListener('click', () =>
        {
            Taps++;
            clearTimeout(TapTimer);
            TapTimer = setTimeout(() => Taps = 0, 1600);
            if (Taps === 4) Toast('4 taps from developer mode…');
            if (Taps >= 7) { Taps = 0; Toast('Developer mode on · nothing breaks, promise'); }
        });
        RefreshAccents();
        El.RefreshAccents = RefreshAccents;
        return El;
    },
});
function ApplyAccent(Index)
{
    Condition.Accent = Index;
    const Tone = AccentTones[Index].A;
    Display.style.setProperty('--Accent', Tone);
    Display.style.setProperty('--AccentRGB', `${Math.round(new THREE.Color(Tone).r * 255)}, ${Math.round(new THREE.Color(Tone).g * 255)}, ${Math.round(new THREE.Color(Tone).b * 255)}`);
    UnderLight.color.set(Tone);
    UnderPool.material.color.set(Tone);
    DiscRing.material.color.set(Tone);
    const Live = Running.find((Run) => Run.App.Id === 'Settings');
    Live?.El.RefreshAccents?.();
}
function ApplyTheme(Theme)
{
    Condition.Theme = Theme;
    Display.classList.toggle('Light', Theme === 'Light');
    const SkyTone = Theme === 'Light' ? '#b9cdc5' : Wallpapers[Condition.Wall].Fog;
    Scene.fog.color.set(SkyTone);
    Scene.background.set(SkyTone);
    Renderer.toneMappingExposure = Theme === 'Light' ? 1.3 : 1.05;
    Scene.environmentIntensity = Theme === 'Light' ? 1.7 : 1.2;
}
function ApplyWallpaper(Index)
{
    Condition.Wall = Index;
    const Wall = Wallpapers[Index];
    if (Condition.Theme === 'Dark') { Scene.fog.color.set(Wall.Fog); Scene.background.set(Wall.Fog); }
    UnderLight.color.set(Wall.Under);
    UnderPool.material.color.set(Wall.Under);
    UnderPool.material.opacity = Wall.UnderLevel;
    if (Index !== Condition.Accent + 1000) DiscRing.material.color.set(AccentTones[Condition.Accent].A);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    CLOCKS, STATUS, WIDGETS
//------------------------------------------------------------------------------------------------------------------------

function RefreshClocks()
{
    const Now = new Date();
    const Text = ClockText(Now);
    const [Hours, Minutes] = Text.split(':');
    Find('StatusClock').textContent = Text;
    for (const [H, M] of [['LockHours', 'LockMinutes'], ['SaverHours', 'SaverMinutes']]) { Find(H).textContent = Hours; Find(M).textContent = Minutes; }
    const DateLine = Now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' });
    Find('LockDate').textContent = DateLine;
    Find('SaverDate').textContent = DateLine;
}
RefreshClocks();
setInterval(RefreshClocks, 8000);

function RefreshWidgets()
{
    Find('WidgetChargePct').textContent = Math.round(Condition.Charge);
    Find('WidgetRangeKm').textContent = Math.round(Condition.Range);
    Find('WidgetRangeFill').style.width = `${Condition.Charge}%`;
    Find('StatusBattFill').style.width = `${Condition.Charge}%`;
    Find('StatusBattText').textContent = `${Math.round(Condition.Charge)}%`;
    Find('LockCarState').textContent = `Locked · ${Math.round(Condition.Charge)}% · ${Math.round(Condition.Range)} km`;
    Find('WidgetTuneFill').style.width = `${Condition.Tune.Fill * 100}%`;
}
RefreshWidgets();
setInterval(RefreshWidgets, 5000);

Find('WidgetCharge').addEventListener('click', () => OpenApp('Configurator'));
Find('WidgetRange').addEventListener('click', () => OpenApp('Navigate'));
Find('WidgetSky').addEventListener('click', () => Toast('Rain until 23:00 · roof and windows are shut'));
Find('WidgetTune').addEventListener('click', () =>
{
    Condition.Tune.On = !Condition.Tune.On;
    Find('WidgetTune').querySelector('.TunePlay').outerHTML = Condition.Tune.On
        ? '<svg class="TunePlay" viewBox="0 0 24 24"><path d="M7 5h4v14H7Zm6 0h4v14h-4Z"/></svg>'
        : '<svg class="TunePlay" viewBox="0 0 24 24"><path d="M8 5v14l11-7Z"/></svg>';
});
Find('SearchPill').addEventListener('click', () => Toast('DriveAI heard: “take me to the lookout” · opening Navigation') || OpenApp('Navigate'));
Find('ShadePlay').addEventListener('click', () => { Condition.Tune.On = !Condition.Tune.On; Find('ShadePlay').innerHTML = Condition.Tune.On ? '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7Zm6 0h4v14h-4Z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7Z"/></svg>'; });

// A message arrives while parked: badge the icon and note the shade.
setTimeout(() =>
{
    Threads[0].Unread = true;
    Condition.Unread = 1;
    RefreshIcons();
    Toast('Kestrel · Coffee at the lookout in 20?');
}, 9000);

//------------------------------------------------------------------------------------------------------------------------
//                                                    FRAME
//------------------------------------------------------------------------------------------------------------------------

let WallLast = performance.now();
function Step(Delta, Elapsed)
{
    const Now = performance.now();
    const Wall = Math.min(0.25, (Now - WallLast) / 1000);
    WallLast = Now;

    // Powertrain idles; the demo drives the stage.
    Train.Step();
    Motion = Link.Fresh('Drive') || Train;
    Condition.Speed = Motion.Kmh;
    if (Condition.Speed > 2)
    {
        Condition.Range = Math.max(0, Condition.Range - (Condition.Speed / 3.6) * Wall * 0.001 * 40);
        Condition.Heading += Math.sin(Elapsed * 0.1) * Wall * 2;
    }

    // X-ray hologram easing (ref 1): body fades, edges and the drivetrain glow through.
    Condition.XrayGoal ??= 0;
    Condition.Xray += ((Condition.App === 'Configurator' || Condition.App === 'Paint' ? Condition.XrayGoal : 0) - Condition.Xray) * (1 - Math.exp(-Wall * 3));
    const X = Condition.Xray;
    if (Vehicle)
    {
        const Fade = 1 - 0.9 * X;
        const Clear = X > 0.01;
        for (const Material of FadeMats)
        {
            if (Material.transparent !== Clear) { Material.transparent = Clear; Material.needsUpdate = true; }
            Material.opacity = Fade;
            Material.depthWrite = !Clear;
        }
        for (const Line of XrayEdges) Line.visible = X > 0.01;
        for (const Material of HoloMats) Material.opacity = Material.userData.Full * X;
        Holo.visible = X > 0.01;
        VehicleTwin.Group.visible = X < 0.4;
        const Hud = X > 0.25;
        if (Hud !== Display.classList.contains('XrayOn')) Display.classList.toggle('XrayOn', Hud);
        if (Hud)
        {
            Find('HudMode').textContent = Condition.Mode;
            Find('HudHeight').textContent = `${Math.round(Condition.Height * 100)}%`;
            Find('HudPitch').textContent = `${Condition.Pitch.toFixed(0)}°`;
            Find('HudRoll').textContent = `${Condition.Roll.toFixed(0)}°`;
        }

        // Inclinometer (ref 4): pose eases to its goal plus a gentle live drift while driving.
        const LivePitch = Condition.PitchGoal + (Condition.Speed > 2 ? Math.sin(Elapsed * 0.7) * 2 : 0);
        const LiveRoll  = Condition.RollGoal + (Condition.Speed > 2 ? Math.sin(Elapsed * 0.55 + 1) * 1.6 : 0);
        Condition.Pitch += (LivePitch - Condition.Pitch) * (1 - Math.exp(-Wall * 4));
        Condition.Roll  += (LiveRoll - Condition.Roll) * (1 - Math.exp(-Wall * 4));
        Vehicle.BodyMount.rotation.x = THREE.MathUtils.degToRad(Condition.Roll);
        Vehicle.BodyMount.rotation.z = THREE.MathUtils.degToRad(Condition.Pitch);
        Vehicle.BodyMount.position.y = Vehicle.RestLift - 0.05 + Condition.Height * 0.17;

        // Turntable on the stage; the top x-ray view instead eases the car level for a readable drivetrain.
        if (Condition.App === 'Configurator' || Condition.App === 'Paint')
        {
            if (Condition.SpinHold)
            {
                const Turn = Vehicle.Root.rotation.y % TAU;
                const Arc = ((0 - Turn + Math.PI) % TAU + TAU) % TAU - Math.PI;
                Vehicle.Root.rotation.y += Arc * (1 - Math.exp(-Wall * 2.5));
            }
            else if (Condition.Turntable) Vehicle.Root.rotation.y += Wall * 0.22;
        }

        for (const Wheel of Vehicle.Wheels) Wheel.Spin.rotation.z -= (Condition.Speed / 3.6) * Wall / 0.509;
        if (Lamps)
        {
            Lamps.State.Brake = Motion.Brake > 0.08 ? 1 : 0;
            Lamps.State.Reverse = Motion.Selector === 'R';
            Lamps.Speed = Condition.Speed;
            Lamps.Step();
        }
        VehicleTwin.Sync();
    }

    // Daydream: idle on the home screen sends the clock drifting over the studio.
    if (!Condition.Locked && Condition.SaverAfter > 0 && Condition.Screen === 'Home' && !Display.classList.contains('ShadeOpen'))
    {
        IdleClock += Wall;
        if (IdleClock > Condition.SaverAfter) Display.classList.add('SaverOn');
    }

    // App steps.
    const Live = Running.find((Run) => Run.App.Id === Condition.App);
    Live?.App.Step?.(Live.El, Wall, Elapsed);
    Live?.El.Step?.(Wall, Elapsed);

    UnderLight.intensity = 4 * (0.6 + 0.4 * Math.sin(Elapsed * 1.1)) * (Condition.Theme === 'Light' ? 0.4 : 1);
    Orbit.Advance(Wall);
    Renderer.render(Scene, Camera);
}

//------------------------------------------------------------------------------------------------------------------------
//                                                    START
//------------------------------------------------------------------------------------------------------------------------

async function Start()
{
    Vehicle = await AssembleVehicle({ Finish });
    Vehicle.RestLift = Vehicle.BodyMount.position.y;
    Scene.add(Vehicle.Root);
    VehicleTwin = MirrorTwin(Vehicle.Root);
    Scene.add(VehicleTwin.Group);
    BuildXray(Vehicle);
    Lamps = MountLamps(Vehicle, { Signature: '#eef3ff', PoolLift: 0.02 });
    Lamps.Set({ Beam: 'Off' });
    RefreshIcons();
    RefreshShade();
    ShowScreen('Lock');
    Orbit.Transit = null;
    Object.assign(Orbit, { Yaw: CameraPresets.Home.Yaw - 0.4, Radius: CameraPresets.Home.Radius + 4 });
    Orbit.Aim(CameraPresets.Home, 2600);
    RunLoop(Step);
}
Start().catch((Problem) => console.error(Problem));

//------------------------------------------------------------------------------------------------------------------------
//                                                    TEST HOOKS
//------------------------------------------------------------------------------------------------------------------------

window.__Vehicle = () => Vehicle;
window.HmiCondition = {
    Condition,
    Train,
    Link,
    Finish,
    Family,
    get Lamps() { return Lamps; },
    Apps,
    Running,
    Unlock,
    Lock: LockNow,
    OpenApp,
    GoHome,
    Back,
    ShowDrawer: () => ShowScreen('Drawer'),
    ShowShade: () => { Display.classList.add('ShadeOpen'); RefreshShade(); },
    ShowRecents: () => { Display.classList.add('RecentsOpen'); RefreshRecents(); },
    Saver: () => Display.classList.add('SaverOn'),
    Orbit,
};

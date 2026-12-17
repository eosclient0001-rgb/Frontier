/*============================================================================================================================================
                                                          VIEWPORTAPPLICATION.JS
============================================================================================================================================*/
// 🧩 Three.js viewport: instanced city, sky and IBL, cascaded sun shadow, GTAO/bloom composite, dust, smoke and embers.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Sky } from "three/addons/objects/Sky.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { SMAAPass } from "three/addons/postprocessing/SMAAPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { CreateInstanceDeck } from "./InstanceDeck.js";

const SOFT_CIRCLE = (() =>
{
    const Canvas = document.createElement("canvas");
    Canvas.width = 64;
    Canvas.height = 64;
    const Context = Canvas.getContext("2d");
    const Gradient = Context.createRadialGradient(32, 32, 0, 32, 32, 32);
    Gradient.addColorStop(0, "rgba(255,255,255,1)");
    Gradient.addColorStop(0.35, "rgba(255,255,255,0.65)");
    Gradient.addColorStop(1, "rgba(255,255,255,0)");
    Context.fillStyle = Gradient;
    Context.fillRect(0, 0, 64, 64);
    const Texture = new THREE.CanvasTexture(Canvas);
    Texture.colorSpace = THREE.SRGBColorSpace;
    return Texture;
})();

function CreateSky()
{
    const SkyMesh = new Sky();
    SkyMesh.scale.setScalar(1600);
    SkyMesh.material.uniforms.turbidity.value = 3.4;
    SkyMesh.material.uniforms.rayleigh.value = 1.7;
    SkyMesh.material.uniforms.mieCoefficient.value = 0.005;
    SkyMesh.material.uniforms.mieDirectionalG.value = 0.83;
    SkyMesh.material.depthWrite = false;
    return SkyMesh;
}

function SunDirection(ElevationDegrees, AzimuthDegrees)
{
    const Phi = THREE.MathUtils.degToRad(90 - ElevationDegrees);
    const Theta = THREE.MathUtils.degToRad(AzimuthDegrees);
    return new THREE.Vector3().setFromSphericalCoords(1, Phi, Theta);
}

function CreateAtmosphere(City)
{
    const Group = new THREE.Group();
    const Bounds = 150;
    const AshCount = 2400;
    const AshPositions = new Float32Array(AshCount * 3);
    const AshSpeed = new Float32Array(AshCount);
    for (let Index = 0; Index < AshCount; ++Index)
    {
        AshPositions[Index * 3] = (Math.random() * 2 - 1) * Bounds;
        AshPositions[Index * 3 + 1] = Math.random() * 120;
        AshPositions[Index * 3 + 2] = (Math.random() * 2 - 1) * Bounds;
        AshSpeed[Index] = 0.4 + Math.random() * 1.2;
    }
    const AshGeometry = new THREE.BufferGeometry();
    AshGeometry.setAttribute("position", new THREE.BufferAttribute(AshPositions, 3));
    const AshMaterial = new THREE.PointsMaterial({
        size: 0.42, map: SOFT_CIRCLE, transparent: true, opacity: 0.5,
        depthWrite: false, color: 0xcbbca8, sizeAttenuation: true
    });
    const Ash = new THREE.Points(AshGeometry, AshMaterial);
    Ash.frustumCulled = false;
    Ash.visible = false;
    Group.add(Ash);

    const Sources = City.buildings
        .filter(Building => Building.exposure > 0.2)
        .sort((First, Second) => Second.exposure - First.exposure)
        .slice(0, 4);
    const PlumeSources = (Sources.length ? Sources : [City.hero]).map(Building => ({
        x: Building.x, z: Building.z, y: Building.height * 0.55, top: Building.height + 55
    }));

    const SmokeCount = 620;
    const SmokePositions = new Float32Array(SmokeCount * 3);
    const SmokeSource = new Uint16Array(SmokeCount);
    const SmokePhase = new Float32Array(SmokeCount);
    const SmokeSpread = new Float32Array(SmokeCount);
    for (let Index = 0; Index < SmokeCount; ++Index)
    {
        SmokeSource[Index] = Index % PlumeSources.length;
        SmokePhase[Index] = Math.random();
        SmokeSpread[Index] = Math.random() * 7 + 1;
        SmokePositions[Index * 3 + 1] = -1000;
    }
    const SmokeGeometry = new THREE.BufferGeometry();
    SmokeGeometry.setAttribute("position", new THREE.BufferAttribute(SmokePositions, 3));
    const SmokeMaterial = new THREE.PointsMaterial({
        size: 26, map: SOFT_CIRCLE, transparent: true, opacity: 0.16,
        depthWrite: false, color: 0x39322c, sizeAttenuation: true
    });
    const Smoke = new THREE.Points(SmokeGeometry, SmokeMaterial);
    Smoke.frustumCulled = false;
    Smoke.visible = false;
    Group.add(Smoke);

    const EmberCount = 520;
    const EmberPositions = new Float32Array(EmberCount * 3);
    const EmberSource = new Uint16Array(EmberCount);
    const EmberPhase = new Float32Array(EmberCount);
    for (let Index = 0; Index < EmberCount; ++Index)
    {
        EmberSource[Index] = Index % PlumeSources.length;
        EmberPhase[Index] = Math.random();
        EmberPositions[Index * 3 + 1] = -1000;
    }
    const EmberGeometry = new THREE.BufferGeometry();
    EmberGeometry.setAttribute("position", new THREE.BufferAttribute(EmberPositions, 3));
    const EmberMaterial = new THREE.PointsMaterial({
        size: 0.42, map: SOFT_CIRCLE, transparent: true, opacity: 0.95, color: 0xff7a2a,
        blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
    });
    const Embers = new THREE.Points(EmberGeometry, EmberMaterial);
    Embers.frustumCulled = false;
    Embers.visible = false;
    Group.add(Embers);

    let Elapsed = 0;
    const Update = (Delta, Damage) =>
    {
        Elapsed += Delta;
        Ash.visible = Damage > 0.06;
        Smoke.visible = Damage > 0.22;
        Embers.visible = Damage > 0.3;
        if (!Ash.visible) return;

        const AshArray = AshGeometry.attributes.position.array;
        for (let Index = 0; Index < AshCount; ++Index)
        {
            AshArray[Index * 3 + 1] -= Delta * AshSpeed[Index];
            AshArray[Index * 3] += Delta * (0.55 + Math.sin(Elapsed * 0.4 + Index) * 0.35);
            if (AshArray[Index * 3 + 1] < 0)
            {
                AshArray[Index * 3 + 1] = 110;
                AshArray[Index * 3] = (Math.random() * 2 - 1) * Bounds;
                AshArray[Index * 3 + 2] = (Math.random() * 2 - 1) * Bounds;
            }
        }
        AshGeometry.attributes.position.needsUpdate = true;

        if (Smoke.visible)
        {
            const SmokeArray = SmokeGeometry.attributes.position.array;
            for (let Index = 0; Index < SmokeCount; ++Index)
            {
                const Source = PlumeSources[SmokeSource[Index]];
                SmokePhase[Index] += Delta * 0.022;
                if (SmokePhase[Index] > 1) SmokePhase[Index] -= 1;
                const Phase = SmokePhase[Index];
                const Spread = SmokeSpread[Index] * (0.4 + Phase * 2.4);
                SmokeArray[Index * 3] = Source.x + Math.sin(Index * 2.1 + Elapsed * 0.2) * Spread;
                SmokeArray[Index * 3 + 1] = Source.y + Phase * (Source.top - Source.y);
                SmokeArray[Index * 3 + 2] = Source.z + Math.cos(Index * 1.7 + Elapsed * 0.16) * Spread;
            }
            SmokeGeometry.attributes.position.needsUpdate = true;
        }

        if (Embers.visible)
        {
            const EmberArray = EmberGeometry.attributes.position.array;
            for (let Index = 0; Index < EmberCount; ++Index)
            {
                const Source = PlumeSources[EmberSource[Index]];
                EmberPhase[Index] += Delta * (0.06 + (Index % 7) * 0.004);
                if (EmberPhase[Index] > 1) EmberPhase[Index] -= 1;
                const Phase = EmberPhase[Index];
                EmberArray[Index * 3] = Source.x + Math.sin(Index * 3.3 + Elapsed * 1.4) * (2.0 + Phase * 6);
                EmberArray[Index * 3 + 1] = Source.y + Phase * 34;
                EmberArray[Index * 3 + 2] = Source.z + Math.cos(Index * 2.3 + Elapsed * 1.1) * (2.0 + Phase * 6);
            }
            EmberGeometry.attributes.position.needsUpdate = true;
        }
    };

    return { group: Group, update: Update };
}

function RotateBuildingPoint(Building, LocalX, LocalZ)
{
    const Cosine = Math.cos(Building.yaw), Sine = Math.sin(Building.yaw);
    return [Building.x + LocalX * Cosine + LocalZ * Sine, Building.z - LocalX * Sine + LocalZ * Cosine];
}

export function CreateViewportApplication(Host, Materials, Callbacks = {})
{
    const Renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", alpha: false });
    Renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    Renderer.setSize(Host.clientWidth, Host.clientHeight);
    Renderer.toneMapping = THREE.ACESFilmicToneMapping;
    Renderer.toneMappingExposure = 1.02;
    Renderer.outputColorSpace = THREE.SRGBColorSpace;
    Renderer.shadowMap.enabled = true;
    Renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    Renderer.localClippingEnabled = true;
    Host.appendChild(Renderer.domElement);

    const Scene = new THREE.Scene();
    Scene.background = new THREE.Color(0x9db4c4);

    const Camera = new THREE.PerspectiveCamera(44, Host.clientWidth / Host.clientHeight, 0.1, 3000);
    Camera.position.set(150, 105, 165);

    const Controls = new OrbitControls(Camera, Renderer.domElement);
    Controls.enableDamping = true;
    Controls.dampingFactor = 0.055;
    Controls.minDistance = 3;
    Controls.maxDistance = 620;
    Controls.maxPolarAngle = Math.PI * 0.495;
    Controls.target.set(0, 32, 0);
    Controls.autoRotateSpeed = 0.3;

    const SkyMesh = CreateSky();
    Scene.add(SkyMesh);

    const SunLight = new THREE.DirectionalLight(0xfff0da, 3.1);
    SunLight.castShadow = true;
    SunLight.shadow.mapSize.set(4096, 4096);
    SunLight.shadow.camera.left = -150;
    SunLight.shadow.camera.right = 150;
    SunLight.shadow.camera.top = 150;
    SunLight.shadow.camera.bottom = -150;
    SunLight.shadow.camera.near = 1;
    SunLight.shadow.camera.far = 700;
    SunLight.shadow.bias = -0.00035;
    SunLight.shadow.normalBias = 0.55;
    Scene.add(SunLight);
    Scene.add(SunLight.target);

    const FillLight = new THREE.DirectionalLight(0xbfd4e6, 0.35);
    FillLight.position.set(-120, 80, -90);
    Scene.add(FillLight);

    const Hemisphere = new THREE.HemisphereLight(0xcfe0ec, 0x4b4740, 0.55);
    Scene.add(Hemisphere);

    Scene.fog = new THREE.FogExp2(0xb7c8d3, 0.00052);

    const Pmrem = new THREE.PMREMGenerator(Renderer);
    Pmrem.compileEquirectangularShader();
    let EnvironmentTarget = null;
    let EnvironmentBucket = -1;

    const Composer = new EffectComposer(Renderer);
    Composer.setSize(Host.clientWidth, Host.clientHeight);
    const RenderPassInstance = new RenderPass(Scene, Camera);
    Composer.addPass(RenderPassInstance);
    const Gtao = new GTAOPass(Scene, Camera, Host.clientWidth, Host.clientHeight);
    Gtao.output = GTAOPass.OUTPUT.Default;
    Gtao.blendIntensity = 0.92;
    Gtao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.4, thickness: 1.0, scale: 1.0, samples: 16, distanceFallOff: 1.0, screenSpaceRadius: false });
    Composer.addPass(Gtao);
    const Bloom = new UnrealBloomPass(new THREE.Vector2(Host.clientWidth, Host.clientHeight), 0.32, 0.55, 0.9);
    Composer.addPass(Bloom);
    const Smaa = new SMAAPass(Host.clientWidth, Host.clientHeight);
    Composer.addPass(Smaa);
    Composer.addPass(new OutputPass());

    let Deck = null;
    let Data = null;
    let Atmosphere = null;
    let SelectionProxies = [];
    let ClippingPlane = null;
    let ClipEnabled = false;
    let Tween = null;
    let CurrentView = { time: 1, damage: 0, systems: {}, isolateFloor: null, hiddenBuildings: new Set() };
    let QualityLevel = "cinematic";

    const Clock = new THREE.Clock();
    let FrameCounter = 0;
    let FrameAccumulator = 0;
    let FramesPerSecond = 0;

    const ApplyAtmosphere = (Damage, Force = false) =>
    {
        const Blend = THREE.MathUtils.clamp(Damage, 0, 1);
        const Elevation = THREE.MathUtils.lerp(36, 8, Blend);
        const Azimuth = THREE.MathUtils.lerp(132, 108, Blend);
        const SunDirectionVector = SunDirection(Elevation, Azimuth);
        SkyMesh.material.uniforms.sunPosition.value.copy(SunDirectionVector);
        SkyMesh.material.uniforms.turbidity.value = THREE.MathUtils.lerp(3.2, 16.0, Blend);
        SkyMesh.material.uniforms.rayleigh.value = THREE.MathUtils.lerp(1.8, 0.55, Blend);
        SkyMesh.material.uniforms.mieCoefficient.value = THREE.MathUtils.lerp(0.0045, 0.032, Blend);
        SkyMesh.material.uniforms.mieDirectionalG.value = THREE.MathUtils.lerp(0.82, 0.93, Blend);

        SunLight.position.copy(SunDirectionVector).multiplyScalar(320);
        SunLight.target.position.set(0, 20, 0);
        SunLight.target.updateMatrixWorld();
        SunLight.color.setHex(0xfff0da).lerp(new THREE.Color(0xffa268), Blend);
        SunLight.intensity = THREE.MathUtils.lerp(3.2, 1.45, Blend);
        FillLight.intensity = THREE.MathUtils.lerp(0.36, 0.18, Blend);
        Hemisphere.intensity = THREE.MathUtils.lerp(0.55, 0.22, Blend);
        Hemisphere.color.setHex(0xcfe0ec).lerp(new THREE.Color(0x8a7156), Blend);
        Hemisphere.groundColor.setHex(0x4b4740).lerp(new THREE.Color(0x2b2320), Blend);

        Scene.fog.color.setHex(0xb7c8d3).lerp(new THREE.Color(0x8a6a4f), Blend);
        Scene.fog.density = THREE.MathUtils.lerp(0.0005, 0.00165, Blend);
        Renderer.toneMappingExposure = THREE.MathUtils.lerp(1.02, 0.92, Blend);
        Bloom.strength = THREE.MathUtils.lerp(0.3, 0.72, Blend);
        Bloom.threshold = THREE.MathUtils.lerp(0.9, 0.62, Blend);

        const Bucket = Blend < 0.08 ? 0 : Blend < 0.45 ? 1 : 2;
        if (Force || Bucket !== EnvironmentBucket)
        {
            EnvironmentBucket = Bucket;
            const EnvironmentScene = new THREE.Scene();
            const EnvironmentSky = CreateSky();
            EnvironmentSky.scale.setScalar(1200);
            EnvironmentSky.material.uniforms.sunPosition.value.copy(SunDirectionVector);
            EnvironmentSky.material.uniforms.turbidity.value = SkyMesh.material.uniforms.turbidity.value;
            EnvironmentSky.material.uniforms.rayleigh.value = SkyMesh.material.uniforms.rayleigh.value;
            EnvironmentSky.material.uniforms.mieCoefficient.value = SkyMesh.material.uniforms.mieCoefficient.value;
            EnvironmentScene.add(EnvironmentSky);
            const GroundSheet = new THREE.Mesh(new THREE.CircleGeometry(500, 32), new THREE.MeshBasicMaterial({ color: 0x3a3630 }));
            GroundSheet.rotation.x = -Math.PI / 2;
            GroundSheet.position.y = -2;
            EnvironmentScene.add(GroundSheet);
            if (EnvironmentTarget) EnvironmentTarget.dispose();
            EnvironmentTarget = Pmrem.fromScene(EnvironmentScene, 0.02, 1, 3000);
            Scene.environment = EnvironmentTarget.texture;
            EnvironmentScene.remove(EnvironmentSky);
            EnvironmentSky.geometry.dispose();
            EnvironmentSky.material.dispose();
            GroundSheet.geometry.dispose();
            GroundSheet.material.dispose();
        }
    };

    const FlyTo = (Position, Target, Duration = 1.35) =>
    {
        Tween = {
            startPosition: Camera.position.clone(),
            endPosition: new THREE.Vector3(Position[0], Position[1], Position[2]),
            startTarget: Controls.target.clone(),
            endTarget: new THREE.Vector3(Target[0], Target[1], Target[2]),
            elapsed: 0,
            duration: Duration
        };
    };

    const PresetPosition = (Name) =>
    {
        if (!Data) return;
        const { city } = Data;
        const Hero = city.hero;
        const Point = (LocalX, LocalZ) => RotateBuildingPoint(Hero, LocalX, LocalZ);
        const LobbyZ = -Hero.depth / 2 - 9;
        const LobbyPoint = Point(0, LobbyZ);
        const FacadePoint = Point(Hero.width * 2.8, -Hero.depth * 4.6);
        const RoofPoint = Point(Hero.width * 0.9, Hero.depth * 1.3);
        const CutPoint = Point(Hero.width * 2.1, -Hero.depth * 2.4);
        const TopFloorY = Hero.levels[Hero.floors - 1] + 1.68;
        const TopFloorPoint = Point(-Hero.width * 0.42, Hero.depth * 0.36);
        const TopFloorLook = Point(Hero.width * 0.4, Hero.depth * 0.3);

        switch (Name)
        {
            case "street":
                FlyTo([city.extent * 0.72, 2.4, city.extent * 0.6], [Hero.x, Hero.height * 0.24, Hero.z]);
                break;
            case "lobby":
            {
                const LobbyX = Hero.core.left - Math.min(5.4, Hero.width * 0.2) * 0.5 - 2.2;
                const LobbyEye = Point(LobbyX, -Hero.depth * 0.34);
                const LobbyLook = Point(LobbyX, Hero.depth * 0.06);
                FlyTo([LobbyEye[0], 1.68, LobbyEye[1]], [LobbyLook[0], 1.62, LobbyLook[1]], 1.5);
                break;
            }
            case "facade":
                FlyTo([FacadePoint[0], Hero.height * 0.18, FacadePoint[1]], [Hero.x, Hero.height * 0.44, Hero.z], 1.6);
                break;
            case "cutaway":
                FlyTo([CutPoint[0], Hero.height * 0.78, CutPoint[1]], [Hero.x, Hero.height * 0.4, Hero.z], 1.6);
                break;
            case "roof":
                FlyTo([RoofPoint[0], Hero.height + 26, RoofPoint[1]], [Hero.x, Hero.height + 2, Hero.z], 1.5);
                break;
            case "topFloor":
                FlyTo([TopFloorPoint[0], TopFloorY, TopFloorPoint[1]], [TopFloorLook[0], TopFloorY - 0.35, TopFloorLook[1]], 1.5);
                break;
            case "ruins":
            {
                const RuinPoint = Point(Hero.width * 2.4, -Hero.depth * 2.9);
                FlyTo([RuinPoint[0], 5.2, RuinPoint[1]], [Hero.x, Hero.height * 0.42, Hero.z], 1.6);
                break;
            }
            case "aerial":
            default:
                FlyTo([city.extent * 1.35, city.extent * 0.95, city.extent * 1.45], [0, 34, 0], 1.4);
                break;
        }
    };

    const FocusBuilding = (BuildingId) =>
    {
        if (!Data) return;
        const Building = Data.city.buildings[BuildingId];
        if (!Building) return;
        const Point = (LocalX, LocalZ) => RotateBuildingPoint(Building, LocalX, LocalZ);
        const CameraPoint = Point(Building.width * 1.15, -Building.depth * 1.5);
        FlyTo([CameraPoint[0], Building.height * 0.52, CameraPoint[1]], [Building.x, Building.height * 0.45, Building.z], 1.3);
    };

    const EnterBuilding = (BuildingId, Kind) =>
    {
        if (!Data) return;
        const Building = Data.city.buildings[BuildingId];
        if (!Building) return;
        const Point = (LocalX, LocalZ) => RotateBuildingPoint(Building, LocalX, LocalZ);
        if (Kind === "top")
        {
            const Floor = Math.max(1, Building.floors - 1);
            const Footprint = Building.footprintAt(Floor);
            const Elevation = Building.levels[Floor] + 1.68;
            const CameraPoint = Point(-Footprint.width * 0.42, Footprint.depth * 0.36);
            const LookPoint = Point(Footprint.width * 0.4, Footprint.depth * 0.3);
            FlyTo([CameraPoint[0], Elevation, CameraPoint[1]], [LookPoint[0], Elevation - 0.35, LookPoint[1]], 1.4);
        }
        else
        {
            const CounterX = Building.core.left - Math.min(5.4, Building.width * 0.2) * 0.5 - 2.2;
            const CameraPoint = Point(CounterX, -Building.depth * 0.34);
            const LookPoint = Point(CounterX, Building.depth * 0.06);
            FlyTo([CameraPoint[0], 1.68, CameraPoint[1]], [LookPoint[0], 1.62, LookPoint[1]], 1.4);
        }
    };

    const CreateSelectionProxies = () =>
    {
        for (const Proxy of SelectionProxies) Scene.remove(Proxy);
        SelectionProxies = [];
        if (!Data) return;
        for (const Building of Data.city.buildings)
        {
            const Geometry = new THREE.BoxGeometry(Building.width, Building.height, Building.depth);
            const Material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
            const Mesh = new THREE.Mesh(Geometry, Material);
            Mesh.position.set(Building.x, Building.height / 2, Building.z);
            Mesh.rotation.y = Building.yaw;
            Mesh.userData.buildingId = Building.id;
            Scene.add(Mesh);
            SelectionProxies.push(Mesh);
        }
    };

    const Raycaster = new THREE.Raycaster();
    const Pointer = new THREE.Vector2();
    let PointerDown = null;

    const HandlePointerDown = (Event) =>
    {
        PointerDown = { x: Event.clientX, y: Event.clientY };
    };

    const HandlePointerUp = (Event) =>
    {
        if (!PointerDown) return;
        const Travel = Math.hypot(Event.clientX - PointerDown.x, Event.clientY - PointerDown.y);
        PointerDown = null;
        if (Travel > 6 || !Data) return;
        const Rect = Renderer.domElement.getBoundingClientRect();
        Pointer.x = ((Event.clientX - Rect.left) / Rect.width) * 2 - 1;
        Pointer.y = -((Event.clientY - Rect.top) / Rect.height) * 2 + 1;
        Raycaster.setFromCamera(Pointer, Camera);
        const Intersections = Raycaster.intersectObjects(SelectionProxies, false);
        if (Intersections.length)
        {
            const BuildingId = Intersections[0].object.userData.buildingId;
            if (Callbacks.onSelect) Callbacks.onSelect(BuildingId);
            FocusBuilding(BuildingId);
        }
        else if (Callbacks.onSelect)
        {
            Callbacks.onSelect(null);
        }
    };

    Renderer.domElement.addEventListener("pointerdown", HandlePointerDown);
    Renderer.domElement.addEventListener("pointerup", HandlePointerUp);

    const SetCity = (NextData) =>
    {
        Data = NextData;
        if (Deck) Deck.dispose();
        Deck = CreateInstanceDeck(Data, Scene, Materials);
        if (Atmosphere) Scene.remove(Atmosphere.group);
        Atmosphere = CreateAtmosphere(Data.city);
        Scene.add(Atmosphere.group);
        CreateSelectionProxies();
        ApplyAtmosphere(CurrentView.damage ?? 0, true);
        if (ClipEnabled)
        {
            ClippingPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), Data.city.hero.x + 3.2);
            Deck.setClipping(ClippingPlane);
        }
        Deck.update(CurrentView);
        PresetPosition("aerial");
    };

    const SetView = (View) =>
    {
        CurrentView = { ...CurrentView, ...View };
        if (View.clip && !ClipEnabled && Data) PresetPosition("cutaway");
        if (!Deck) return;
        const Result = Deck.update(CurrentView);
        const ClipWanted = !!View.clip;
        if (ClipWanted !== ClipEnabled)
        {
            ClipEnabled = ClipWanted;
            if (ClipEnabled && Data)
            {
                ClippingPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), Data.city.hero.x + 3.2);
                Deck?.setClipping(ClippingPlane);
            }
            else
            {
                Deck?.setClipping(null);
            }
        }
        Atmosphere.update(0, CurrentView.damage ?? 0);
        return Result;
    };

    const SetDamageAtmosphere = (Damage) =>
    {
        ApplyAtmosphere(Damage);
    };

    const SetQuality = (Level) =>
    {
        QualityLevel = Level;
        const Cinematic = Level === "cinematic";
        Gtao.enabled = Cinematic;
        Bloom.enabled = Cinematic;
        Renderer.shadowMap.enabled = Cinematic;
        Renderer.setPixelRatio(Math.min(window.devicePixelRatio, Cinematic ? 1.75 : 1.0));
        Smaa.enabled = true;
        Bloom.strength = Cinematic ? 0.4 : 0;
        Renderer.shadowMap.needsUpdate = true;
    };

    const HandleResize = () =>
    {
        const Width = Host.clientWidth, Height = Host.clientHeight;
        Camera.aspect = Width / Math.max(1, Height);
        Camera.updateProjectionMatrix();
        Renderer.setSize(Width, Height);
        Composer.setSize(Width, Height);
        Gtao.setSize(Width, Height);
        Smaa.setSize(Width, Height);
        Bloom.setSize(Width, Height);
    };
    window.addEventListener("resize", HandleResize);

    const Animate = () =>
    {
        const Delta = Math.min(0.05, Clock.getDelta());
        if (Tween)
        {
            Tween.elapsed += Delta;
            const Progress = Math.min(1, Tween.elapsed / Tween.duration);
            const Eased = Progress < 0.5 ? 4 * Progress * Progress * Progress : 1 - Math.pow(-2 * Progress + 2, 3) / 2;
            Camera.position.lerpVectors(Tween.startPosition, Tween.endPosition, Eased);
            Controls.target.lerpVectors(Tween.startTarget, Tween.endTarget, Eased);
            if (Progress >= 1) Tween = null;
        }
        Controls.update();
        if (Atmosphere) Atmosphere.update(Delta, CurrentView.damage ?? 0);
        Composer.render();

        FrameCounter += 1;
        FrameAccumulator += Delta;
        if (FrameAccumulator > 0.5)
        {
            FramesPerSecond = Math.round(FrameCounter / FrameAccumulator);
            FrameCounter = 0;
            FrameAccumulator = 0;
            if (Callbacks.onStats)
            {
                const Info = Renderer.info;
                Callbacks.onStats({
                    fps: FramesPerSecond,
                    drawCalls: Info.render.calls,
                    triangles: Info.render.triangles,
                    quality: QualityLevel,
                    clip: ClipEnabled
                });
            }
        }
        requestAnimationFrame(Animate);
    };

    requestAnimationFrame(Animate);

    return {
        renderer: Renderer,
        scene: Scene,
        camera: Camera,
        controls: Controls,
        setCity: SetCity,
        setView: SetView,
        setAtmosphere: SetDamageAtmosphere,
        setQuality: SetQuality,
        flyTo: PresetPosition,
        focusBuilding: FocusBuilding,
        enterBuilding: EnterBuilding,
        resize: HandleResize,
        applyAtmosphere: ApplyAtmosphere,
        get deck() { return Deck; }
    };
}

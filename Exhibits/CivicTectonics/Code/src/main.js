/*============================================================================================================================================
                                                              MAIN.JS
============================================================================================================================================*/
// 🧩 Application entry: generates the city, mounts the viewport and binds the construction, ruin and inspection interface.

import { GenerateCity } from "./blueprint/CityAssembly.js";
import { DEFAULT_SYSTEMS } from "./presentation/PresentationFilter.js";
import { DescribeConstructionStage } from "./blueprint/ChronologySchedule.js";
import { CreateSurfaceTextureAtlas } from "./view/SurfaceTextures.js";
import { CreateSurfaceMaterials } from "./view/SurfaceMaterials.js";
import { CreateViewportApplication } from "./view/ViewportApplication.js";
import {
    QueryInterface, SetLoading, HideLoading, ShowError, UpdateStatsBar, UpdateCitySummary,
    UpdateBuildingCard, PopulateFloors, SetPlayState, FormatCompact
} from "./view/ControlDeck.js";

const Interface = QueryInterface();

const State = {
    seed: 2437,
    gridSpan: 3,
    blastPreset: "edge",
    damage: 0,
    atmosphere: true,
    time: 1,
    playing: false,
    speed: 1,
    isolateFloor: null,
    clip: false,
    systems: { ...DEFAULT_SYSTEMS },
    selected: null,
    mode: "complete",
    quality: "cinematic"
};

let Data = null;
let Viewport = null;
let Textures = null;
let Materials = null;
let Busy = false;
let PresentationQueued = false;
let LastHintDamage = -1;
let BuildSeconds = 0;

const NextFrame = () => new Promise((Resolve) => requestAnimationFrame(() => Resolve()));

function AllSystems()
{
    return Object.fromEntries(Object.keys(DEFAULT_SYSTEMS).map(Key => [Key, true]));
}

function BuildView()
{
    return {
        time: State.time,
        damage: State.damage,
        systems: State.systems,
        isolateFloor: State.isolateFloor,
        clip: State.clip,
        revealRebar: State.mode === "cutaway" || State.mode === "structure",
        hiddenBuildings: new Set()
    };
}

function SyncTimelineInterface()
{
    const Percent = Math.round(State.time * 1000);
    Interface["timeline-slider"].value = String(Percent);
    Interface["timeline-secondary"].value = String(Percent);
    Interface["timeline-time"].textContent = `${Math.round(State.time * 100)}%`;
    Interface["timeline-phase"].style.width = `${State.time * 100}%`;

    const Stage = DescribeConstructionStage(State.time);
    Interface["phase-label"].textContent = Stage;
    Interface["timeline-stage"].textContent = State.time >= 1 ? "Commissioning complete" : Stage;
    Interface["construction-summary"].textContent = State.time >= 1 ? "Complete" : Stage;

    if (Data)
    {
        const Hero = Data.city.hero;
        const Progress = Hero.schedule.ProgressAt(State.time);
        Interface["built-label"].textContent = State.time >= 1
            ? `${Hero.floors} floors · handover`
            : `${Progress.builtFloors} / ${Progress.totalFloors} floors cast`;
        Interface["timeline-meta"].textContent = `Tower ${String(Hero.id + 1).padStart(2, "0")} · ${Hero.floors} floors · ${Hero.height.toFixed(0)} m`;
    }
    SetPlayState(Interface, State.playing);
}

function SyncRuinInterface()
{
    const Damage = State.damage;
    Interface["damage-value"].textContent = `${Math.round(Damage * 100)}%`;
    Interface["damage-slider"].value = String(Math.round(Damage * 100));
    Interface["ruin-summary"].textContent = Damage <= 0.001 ? "Intact" : Damage < 0.3 ? "Scarred" : Damage < 0.65 ? "Breached" : "Gutted";
    Interface["atmosphere-toggle"].checked = State.atmosphere;

    if (!Data || LastHintDamage === Damage) return;
    LastHintDamage = Damage;
    let Stripped = 0, Debris = 0;
    for (const Primitive of Data.primitives)
    {
        if (Primitive.damageOnly)
        {
            if (Damage >= Primitive.damageAt) ++Debris;
        }
        else if (Number.isFinite(Primitive.fragility) && Damage * Primitive.exposure >= Primitive.fragility)
        {
            ++Stripped;
        }
    }
    Interface["ruin-hint"].textContent = Damage <= 0.001
        ? "0 panels stripped · 0 debris pieces exposed"
        : `${FormatCompact(Stripped)} panels stripped · ${FormatCompact(Debris)} debris pieces exposed`;
}

function RequestPresentation()
{
    if (PresentationQueued || !Viewport) return;
    PresentationQueued = true;
    requestAnimationFrame(() =>
    {
        PresentationQueued = false;
        const Result = Viewport.setView(BuildView());
        Viewport.applyAtmosphere(State.atmosphere ? State.damage : 0);
        if (Result)
        {
            UpdateStatsBar(Interface, { instances: Result.visibleInstances });
        }
        SyncTimelineInterface();
        SyncRuinInterface();
    });
}

function SyncModeButtons()
{
    for (const Button of Interface.modeButtons) Button.classList.toggle("is-active", Button.dataset.mode === State.mode);
    for (const Input of Interface.layerInputs) Input.checked = State.systems[Input.dataset.system] !== false;
}

function ApplyMode(Mode)
{
    State.mode = Mode;
    State.isolateFloor = null;
    Interface["floor-select"].value = "";

    if (Mode === "complete")
    {
        State.systems = AllSystems();
        State.clip = false;
    }
    else if (Mode === "cutaway")
    {
        State.systems = AllSystems();
        State.clip = true;
    }
    else if (Mode === "structure")
    {
        State.systems = { ...AllSystems(), envelope: false, interior: false, lobby: false, mep: false, roof: false, construction: false };
        State.clip = false;
    }
    else if (Mode === "systems")
    {
        State.systems = { ...AllSystems(), envelope: false, interior: false, lobby: false, rebar: false, roof: false, construction: false };
        State.clip = false;
    }
    else if (Mode === "ruins")
    {
        State.systems = AllSystems();
        State.clip = false;
        State.atmosphere = true;
        if (State.damage < 0.6) State.damage = 0.86;
        LastHintDamage = -1;
        Viewport?.flyTo("ruins");
        Interface["camera-summary"].textContent = "Ruin study";
    }

    SyncModeButtons();
    SyncRuinInterface();
    RequestPresentation();
}

function ApplyCamera(Name, Label)
{
    if (!Viewport) return;
    Viewport.flyTo(Name);
    if (Label) Interface["camera-summary"].textContent = Label;
}

function Regenerate()
{
    if (Busy) return;
    Busy = true;
    Interface["generate-button"].disabled = true;
    Interface["generation-time"].textContent = "rebuilding…";

    setTimeout(() =>
    {
        try
        {
            const Start = performance.now();
            Data = GenerateCity({
                seed: State.seed,
                gridSpan: State.gridSpan,
                damage: State.damage,
                blastPreset: State.blastPreset
            });
            BuildSeconds = (performance.now() - Start) / 1000;
            State.isolateFloor = null;
            State.selected = null;
            Interface["floor-select"].value = "";
            UpdateBuildingCard(Interface, null, null);
            PopulateFloors(Interface["floor-select"], Data.city.hero.floors);
            UpdateCitySummary(Interface, Data.stats, BuildSeconds);
            Interface["city-summary"].textContent = `${Data.stats.buildings.length} towers`;
            Viewport?.setCity(Data);
            Viewport?.setQuality(State.quality);
            LastHintDamage = -1;
            SyncTurnInterface();
            RequestPresentation();
        }
        catch (Error)
        {
            console.error(Error);
            Interface["generation-time"].textContent = "generation failed";
        }
        finally
        {
            Busy = false;
            Interface["generate-button"].disabled = false;
        }
    }, 60);
}

function SyncTurnInterface()
{
    SyncTimelineInterface();
    SyncRuinInterface();
    SyncModeButtons();
}

function SetPlaying(Playing)
{
    if (Playing && State.time >= 0.999) State.time = 0;
    State.playing = Playing;
    SetPlayState(Interface, Playing);
    SyncTimelineInterface();
}

function ScrubTimeline(Value)
{
    State.time = Math.max(0, Math.min(1, Number(Value) / 1000));
    if (State.time >= 1) State.playing = false;
    SyncTimelineInterface();
    RequestPresentation();
}

function BindInterface()
{
    Interface["generate-button"].addEventListener("click", () =>
    {
        const Parsed = Number(Interface["seed-input"].value);
        State.seed = Number.isFinite(Parsed) ? Math.max(1, Math.floor(Parsed)) : 2437;
        Interface["seed-input"].value = String(State.seed);
        Regenerate();
    });

    Interface["seed-input"].addEventListener("keydown", (Event) =>
    {
        if (Event.key === "Enter") Interface["generate-button"].click();
    });

    Interface["grid-select"].addEventListener("change", (Event) =>
    {
        State.gridSpan = Number(Event.target.value);
        Regenerate();
    });

    Interface["blast-select"].addEventListener("change", (Event) =>
    {
        State.blastPreset = Event.target.value;
        Regenerate();
    });

    Interface["play-button"].addEventListener("click", () => SetPlaying(!State.playing));
    Interface["timeline-play"].addEventListener("click", () => SetPlaying(!State.playing));

    Interface["speed-select"].addEventListener("change", (Event) => { State.speed = Number(Event.target.value); });

    const TimelineInput = (Event) => ScrubTimeline(Event.target.value);
    Interface["timeline-slider"].addEventListener("input", TimelineInput);
    Interface["timeline-secondary"].addEventListener("input", TimelineInput);

    Interface["floor-select"].addEventListener("change", (Event) =>
    {
        State.isolateFloor = Event.target.value === "" ? null : Number(Event.target.value);
        State.mode = "custom";
        SyncModeButtons();
        RequestPresentation();
    });

    Interface["damage-slider"].addEventListener("input", (Event) =>
    {
        State.damage = Number(Event.target.value) / 100;
        SyncRuinInterface();
        RequestPresentation();
    });

    Interface["atmosphere-toggle"].addEventListener("change", (Event) =>
    {
        State.atmosphere = Event.target.checked;
        Viewport?.applyAtmosphere(State.atmosphere ? State.damage : 0);
    });

    for (const Button of Interface.modeButtons)
    {
        Button.addEventListener("click", () => ApplyMode(Button.dataset.mode));
    }

    for (const Button of Interface.cameraButtons)
    {
        Button.addEventListener("click", () => ApplyCamera(Button.dataset.camera, Button.textContent.trim()));
    }

    for (const Input of Interface.layerInputs)
    {
        Input.addEventListener("change", () =>
        {
            State.systems[Input.dataset.system] = Input.checked;
            State.mode = "custom";
            SyncModeButtons();
            RequestPresentation();
        });
    }

    Interface["orbit-toggle"].addEventListener("change", (Event) =>
    {
        if (Viewport) Viewport.controls.autoRotate = Event.target.checked;
    });

    Interface["quality-select"].addEventListener("change", (Event) =>
    {
        State.quality = Event.target.value;
        Viewport?.setQuality(State.quality);
    });

    Interface["deck-toggle"].addEventListener("click", () => Interface.controls.classList.toggle("is-open"));

    Interface["card-close"].addEventListener("click", () =>
    {
        State.selected = null;
        UpdateBuildingCard(Interface, null, null);
    });

    Interface["card-top-floor"].addEventListener("click", () =>
    {
        if (State.selected === null || !Viewport) return;
        Viewport.enterBuilding(State.selected, "top");
    });

    Interface["card-lobby"].addEventListener("click", () =>
    {
        if (State.selected === null || !Viewport) return;
        Viewport.enterBuilding(State.selected, "lobby");
    });

    document.addEventListener("keydown", (Event) =>
    {
        const Tag = document.activeElement?.tagName;
        if (Tag === "INPUT" || Tag === "SELECT" || Tag === "TEXTAREA") return;
        if (Event.code === "Space") { Event.preventDefault(); SetPlaying(!State.playing); }
        if (Event.key === "c" || Event.key === "C") ApplyMode(State.mode === "cutaway" ? "complete" : "cutaway");
        if (Event.key === "1") ApplyMode("complete");
        if (Event.key === "2") ApplyMode("cutaway");
        if (Event.key === "3") ApplyMode("structure");
        if (Event.key === "4") ApplyMode("systems");
        if (Event.key === "5") ApplyMode("ruins");
    });
}

function HandleSelection(BuildingId)
{
    if (!Data) return;
    if (BuildingId === null || BuildingId === undefined)
    {
        State.selected = null;
        UpdateBuildingCard(Interface, null, null);
        return;
    }
    State.selected = BuildingId;
    const Building = Data.city.buildings[BuildingId];
    const Summary = Data.stats.buildings[BuildingId];
    UpdateBuildingCard(Interface, Building, Summary);
    const PointLabel = `Tower ${String(BuildingId + 1).padStart(2, "0")}`;
    Interface["camera-summary"].textContent = PointLabel;
}

function StartClock()
{
    let Previous = performance.now();
    let DeckAccumulator = 0;
    const Frame = (Now) =>
    {
        const Delta = Math.min(0.06, (Now - Previous) / 1000);
        Previous = Now;
        if (State.playing)
        {
            State.time = Math.min(1, State.time + (Delta * State.speed) / 68);
            DeckAccumulator += Delta;
            if (DeckAccumulator > 0.085)
            {
                DeckAccumulator = 0;
                RequestPresentation();
            }
            SyncTimelineInterface();
            if (State.time >= 1)
            {
                State.playing = false;
                SetPlayState(Interface, false);
            }
        }
        requestAnimationFrame(Frame);
    };
    requestAnimationFrame(Frame);
}

async function Start()
{
    if (!window.WebGL2RenderingContext)
    {
        ShowError(Interface, "This browser does not expose WebGL 2. Update the browser or enable hardware acceleration.");
        return;
    }
    const ProbeCanvas = document.createElement("canvas");
    if (!ProbeCanvas.getContext("webgl2"))
    {
        ShowError(Interface, "A WebGL 2 context could not be created. Hardware acceleration may be disabled.");
        return;
    }

    SetLoading(Interface, 0.06, "Weaving procedural surfaces…");
    await NextFrame();
    Textures = CreateSurfaceTextureAtlas();

    SetLoading(Interface, 0.34, "Mixing concrete, glass and galvanised steel…");
    await NextFrame();
    Materials = CreateSurfaceMaterials(Textures);

    SetLoading(Interface, 0.52, "Raising structural frames and reinforcement…");
    await NextFrame();

    const StartTime = performance.now();
    Data = GenerateCity({ seed: State.seed, gridSpan: State.gridSpan, damage: State.damage, blastPreset: State.blastPreset });
    BuildSeconds = (performance.now() - StartTime) / 1000;

    SetLoading(Interface, 0.74, "Hanging curtain walls and fitting out floors…");
    await NextFrame();

    Viewport = CreateViewportApplication(Interface.viewport, Materials, {
        onStats: (Payload) => UpdateStatsBar(Interface, Payload),
        onSelect: HandleSelection
    });

    SetLoading(Interface, 0.88, "Staging cranes, rubble and blast exposure…");
    Viewport.setCity(Data);
    Viewport.setView(BuildView());
    Viewport.applyAtmosphere(0);
    Viewport.setQuality("cinematic");

    UpdateCitySummary(Interface, Data.stats, BuildSeconds);
    PopulateFloors(Interface["floor-select"], Data.city.hero.floors);
    SyncTurnInterface();
    SetLoading(Interface, 1, "Ready");
    await NextFrame();
    await NextFrame();
    HideLoading(Interface);
    UpdateStatsBar(Interface, { instances: Data.stats.totalPrimitives });

    BindInterface();
    StartClock();
}

Start().catch((Error) =>
{
    console.error(Error);
    ShowError(Interface, `The city could not be generated: ${Error.message}`);
});

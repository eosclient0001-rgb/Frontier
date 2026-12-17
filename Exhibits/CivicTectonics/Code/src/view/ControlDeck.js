/*============================================================================================================================================
                                                          CONTROLDECK.JS
============================================================================================================================================*/
// 🧩 Interface element lookup, formatting and card projection for the city laboratory.

import { FACADE_STYLE_LABELS } from "../blueprint/CityBlueprint.js";

const ELEMENT_IDS = [
    "viewport", "controls", "deck-toggle", "seed-input", "generate-button", "grid-select", "city-summary", "city-hint",
    "play-button", "play-icon", "phase-label", "built-label", "speed-select", "timeline-slider", "floor-select",
    "damage-slider", "damage-value", "blast-select", "atmosphere-toggle", "ruin-summary", "ruin-hint",
    "stats-fps", "stats-draws", "stats-tris", "stats-instances",
    "orbit-toggle", "quality-select", "generation-time",
    "building-card", "card-index", "card-title", "card-close", "card-floors", "card-height", "card-footprint",
    "card-primitives", "card-exposure", "card-structure", "card-top-floor", "card-lobby",
    "timeline-dock", "timeline-stage", "timeline-meta", "timeline-play", "timeline-play-icon", "timeline-time",
    "timeline-secondary", "timeline-phase", "construction-summary", "camera-summary",
    "loading", "loading-label", "loading-fill", "error-panel", "error-message"
];

export function QueryInterface()
{
    const Elements = {};
    const Missing = [];
    for (const Id of ELEMENT_IDS)
    {
        Elements[Id] = document.getElementById(Id);
        if (!Elements[Id]) Missing.push(Id);
    }
    if (Missing.length > 0) console.error(`[CivicTectonics] Missing interface elements: ${Missing.join(", ")}`);
    Elements.layerInputs = [...document.querySelectorAll("[data-system]")];
    Elements.modeButtons = [...document.querySelectorAll("[data-mode]")];
    Elements.cameraButtons = [...document.querySelectorAll("[data-camera]")];
    return Elements;
}

export function FormatCompact(Value)
{
    if (Value >= 1000000) return `${(Value / 1000000).toFixed(2)}M`;
    if (Value >= 10000) return `${(Value / 1000).toFixed(1)}k`;
    return Value.toLocaleString("en-US");
}

export function PopulateFloors(Select, FloorCount)
{
    Select.innerHTML = "";
    const All = document.createElement("option");
    All.value = "";
    All.textContent = "All floors";
    Select.appendChild(All);
    for (let Floor = FloorCount - 1; Floor >= 0; --Floor)
    {
        const Option = document.createElement("option");
        Option.value = String(Floor);
        Option.textContent = Floor === 0 ? "Floor 0 — lobby" : `Floor ${Floor} — level ${Floor + 1}`;
        Select.appendChild(Option);
    }
}

export function UpdateStatsBar(Elements, Payload)
{
    if (Payload.fps !== undefined) Elements["stats-fps"].textContent = String(Payload.fps);
    if (Payload.drawCalls !== undefined) Elements["stats-draws"].textContent = String(Payload.drawCalls);
    if (Payload.triangles !== undefined) Elements["stats-tris"].textContent = FormatCompact(Payload.triangles);
    if (Payload.instances !== undefined) Elements["stats-instances"].textContent = FormatCompact(Payload.instances);
}

export function UpdateCitySummary(Elements, Stats, BuildSeconds)
{
    const Buildings = Stats.buildings.length;
    Elements["city-summary"].textContent = `${Buildings} tower${Buildings === 1 ? "" : "s"}`;
    Elements["city-hint"].textContent = `${Buildings} towers · ${FormatCompact(Stats.totalPrimitives)} primitives · ${BuildSeconds.toFixed(1)} s build`;
    Elements["generation-time"].textContent = `${BuildSeconds.toFixed(1)} s generation`;
}

export function UpdateBuildingCard(Elements, Building, Summary)
{
    if (!Building)
    {
        Elements["building-card"].hidden = true;
        return;
    }
    Elements["building-card"].hidden = false;
    Elements["card-index"].textContent = `Tower ${String(Building.id + 1).padStart(2, "0")}`;
    Elements["card-title"].textContent = FACADE_STYLE_LABELS[Building.style] || Building.style;
    Elements["card-floors"].textContent = String(Building.floors);
    Elements["card-height"].textContent = `${Building.height.toFixed(1)} m`;
    Elements["card-footprint"].textContent = `${Building.width.toFixed(0)} × ${Building.depth.toFixed(0)} m`;
    Elements["card-primitives"].textContent = FormatCompact(Summary?.primitives ?? 0);
    Elements["card-exposure"].textContent = `${Math.round((Building.exposure ?? 0) * 100)}%`;
    Elements["card-structure"].textContent = `${Math.max(2, Math.round(Building.width / 7.4) + 1)} × ${Math.max(2, Math.round(Building.depth / 7.2) + 1)} bays`;
}

export function SetLoading(Elements, Fraction, Label)
{
    Elements["loading-fill"].style.width = `${Math.max(3, Math.min(100, Fraction * 100))}%`;
    if (Label) Elements["loading-label"].textContent = Label;
}

export function HideLoading(Elements)
{
    Elements["loading"].classList.add("is-hidden");
}

export function ShowError(Elements, Message)
{
    Elements.loading.classList.add("is-hidden");
    Elements["error-panel"].hidden = false;
    if (Message) Elements["error-message"].textContent = Message;
}

export function SetPlayState(Elements, Playing)
{
    const Path = Playing ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5l11 7-11 7z";
    if (Elements["play-icon"]) Elements["play-icon"].setAttribute("d", Path);
    if (Elements["timeline-play-icon"]) Elements["timeline-play-icon"].setAttribute("d", Path);
    Elements["play-button"].setAttribute("aria-label", Playing ? "Pause construction" : "Play construction");
    Elements["timeline-play"].setAttribute("aria-label", Playing ? "Pause timeline" : "Play timeline");
}

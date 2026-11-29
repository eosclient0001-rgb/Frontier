//============================================================================================================================================
//                                                               WORKSPACE.JSX
//============================================================================================================================================
// 🧩 Building Generator workspace in the Project Zero editor layout: Outliner on the left (street → buildings → levels → facade, entrance,
// balconies, slab, stair · roof · street), the 3D viewport in the middle (time of day, section cut, reroll, focus) and the Inspector on
// the right with numbered pages (Preset, Massing, Facade, Openings, Balconies, Interior, Roof). Every edit is an override that a reroll
// keeps; everything else is sampled again from the new seed.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Building2, ShoppingBag, House, Layers, AppWindow, DoorOpen, Armchair, Footprints, Rows3, Triangle, Fan, Waypoints, Car, Lamp, Route, Sprout,
  Sun, Sunset, Moon, Scissors, Dices, Focus, Eye, EyeOff, ChevronDown, Search, RotateCcw, Check, Hash, LayoutGrid,
} from "lucide-react";
import { Stage, THREE } from "../Shared/Studio/Render.js";
import { SurfaceLibrary } from "./Surfaces.js";
import { ConstructDocument } from "./Generator.js";
import { Presets, PresetKeys, Categories, Fields, Pages, Options } from "./Presets.js";
import { InspectorTabs } from "../ProjectZeroEditor/InspectorTabs.jsx";
import "../ProjectZeroEditor/Editor.css";
import "./Workspace.css";

const Symbols = {
  Office: Building2, Shop: ShoppingBag, House, Level: Layers, Facade: AppWindow, Door: DoorOpen, Interior: Armchair, Stair: Footprints,
  Balcony: Rows3, Terrace: Sprout, Roof: Triangle, Plant: Fan, Escape: Waypoints, Street: Route, Lamp, Car,
};
const Times = {
  Day: { Label: "Day", Symbol: Sun, Sky: "#b7c6d6", Sun: "#fff3df", SunStrength: 2.7, Hemi: 1.35, Glow: 0.12, Exposure: 1.0, Azimuth: 35, Elevation: 52 },
  Dusk: { Label: "Dusk", Symbol: Sunset, Sky: "#d39a78", Sun: "#ffb27a", SunStrength: 1.6, Hemi: 0.7, Glow: 0.85, Exposure: 1.05, Azimuth: 70, Elevation: 11 },
  Night: { Label: "Night", Symbol: Moon, Sky: "#0d1420", Sun: "#9db4ff", SunStrength: 0.35, Hemi: 0.42, Glow: 1.35, Exposure: 1.3, Azimuth: 200, Elevation: 40 },
};
const Order = { Facade: 0, Entrance: 1, Shops: 2, Bays: 3, Balconies: 4, Terrace: 5, Interior: 6, Stair: 7, Structure: 0, Plant: 1, Bulkhead: 2, Ground: 0, Furniture: 1, Cars: 2 };
const PageLabels = { Preset: "Preset", Massing: "Massing", Facade: "Facade", Openings: "Openings", Balconies: "Balconies", Interior: "Interior", Roof: "Roof" };

// ---------------------------------------------------------------------------------------------------- outliner rows

function Rank(Segment)
{
  if (/^B\d+$/.test(Segment)) return [0, +Segment.slice(1)];
  if (/^L\d+$/.test(Segment)) return [1, +Segment.slice(1)];
  if (Segment === "Roof") return [2, 0];
  if (Segment === "Escape") return [3, 0];
  return [4, Order[Segment] ?? 9];
}

function CollectRows(Built)
{
  const All = [{ Id: "Street", Label: Built.Street, Note: `${Built.Buildings.length} building${Built.Buildings.length > 1 ? "s" : ""} · ${Built.Total.toFixed(1)} m frontage`, Symbol: "Street" }];
  for (const Building of Built.Buildings) for (const Row of Building.Rows) All.push({ ...Row, Id: "Street/" + Row.Id });
  for (const Row of Built.Site.Rows) All.push({ ...Row, Id: "Street/" + Row.Id });
  const Known = new Set(All.map((Row) => Row.Id));
  // Parents that were never described still need a row.
  for (const Row of [...All])
  {
    const Segments = Row.Id.split("/");
    for (let Cut = 1; Cut < Segments.length; Cut++)
    {
      const Parent = Segments.slice(0, Cut).join("/");
      if (!Known.has(Parent)) { Known.add(Parent); All.push({ Id: Parent, Label: Segments[Cut - 1], Note: "", Symbol: "Level" }); }
    }
  }
  const Compare = (A, B) =>
  {
    const X = A.Id.split("/"), Y = B.Id.split("/");
    for (let At = 0; At < Math.min(X.length, Y.length); At++)
    {
      if (X[At] === Y[At]) continue;
      if (X[At] === "Site") return 1;
      if (Y[At] === "Site") return -1;
      const [P, Q] = [Rank(X[At]), Rank(Y[At])];
      return P[0] - Q[0] || P[1] - Q[1] || X[At].localeCompare(Y[At]);
    }
    return X.length - Y.length;
  };
  All.sort(Compare);
  return All.map((Row) => ({ ...Row, Depth: Row.Id.split("/").length - 1, Parent: Row.Id.includes("/") ? Row.Id.slice(0, Row.Id.lastIndexOf("/")) : null }));
}

// ---------------------------------------------------------------------------------------------------- controls (PZE look)

function Slider({ Field, Shown, Assign, Changed })
{
  const Minimum = Field.Minimum ?? 0, Maximum = Field.Maximum ?? 1, Decimals = Field.Control === "Whole" ? 0 : Field.Decimals ?? 2;
  const Scale = Field.DisplayScale || 1;
  const Fill = Math.min(1, Math.max(0, (Shown - Minimum) / (Maximum - Minimum)));
  const Write = (Input) => { const Number_ = +Input; if (Number.isFinite(Number_)) Assign(Math.min(Maximum, Math.max(Minimum, Field.Control === "Whole" ? Math.round(Number_) : Number_))); };
  return (
    <label className={"field bg-field" + (Changed ? " bg-changed" : "")} data-field={Field.Key}>
      <span>{Field.Label}</span>
      <div className="slider-pill">
        <div className="split-value">
          <input aria-label={Field.Label + " amount"} type="number" min={Minimum * Scale} max={Maximum * Scale} step={10 ** -Decimals} value={Number((Shown * Scale).toFixed(Decimals))} onChange={(Event) => Write(Event.target.value / Scale)} />
          <small>{Field.Unit}</small>
        </div>
        <input aria-label={Field.Label} type="range" min={Minimum} max={Maximum} step={Field.Control === "Whole" ? 1 : 10 ** -Decimals} value={Shown} style={{ "--fill": `${100 * Fill}%` }} onChange={(Event) => Write(Event.target.value)} />
      </div>
    </label>
  );
}

function Choice({ Label, Shown, Choices, Assign, Changed, Key_ })
{
  return (
    <label className={"field bg-field" + (Changed ? " bg-changed" : "")} data-field={Key_}>
      <span>{Label}</span>
      <select aria-label={Label} value={Shown} onChange={(Event) => Assign(Event.target.value)}>
        {Choices.map((Entry) => <option key={Entry} value={Entry}>{Entry}</option>)}
      </select>
    </label>
  );
}

function Switch({ Label, Shown, Assign, Changed, Key_ })
{
  return (
    <label className={"switch-row bg-field" + (Changed ? " bg-changed" : "")} data-field={Key_}>
      <span>{Label}</span>
      <button type="button" aria-label={Label} aria-pressed={!!Shown} className={"toggle" + (Shown ? " on" : "")} onClick={() => Assign(!Shown)}><i /></button>
    </label>
  );
}

function Colour({ Label, Shown, Assign, Changed, Key_ })
{
  return (
    <label className={"colour-field bg-field" + (Changed ? " bg-changed" : "")} data-field={Key_}>
      <span>{Label}</span>
      <output>{Shown}</output>
      <input aria-label={Label} type="color" value={Shown} onChange={(Event) => Assign(Event.target.value)} />
    </label>
  );
}

function FieldControl({ Field, Specification, Overrides, Assign })
{
  const Shown = Specification[Field.Key];
  const Changed = Overrides[Field.Key] !== undefined;
  const Write = (Next) => Assign(Field.Key, Next);
  if (Field.Control === "Select") return <Choice Key_={Field.Key} Label={Field.Label} Shown={Shown} Choices={Options[Field.Key]} Assign={Write} Changed={Changed} />;
  if (Field.Control === "Switch") return <Switch Key_={Field.Key} Label={Field.Label} Shown={Shown} Assign={Write} Changed={Changed} />;
  if (Field.Control === "Colour") return <Colour Key_={Field.Key} Label={Field.Label} Shown={Shown} Assign={Write} Changed={Changed} />;
  return <Slider Field={Field} Shown={Shown} Assign={Write} Changed={Changed} />;
}

function Readout({ Label, Shown })
{
  return <div className="readout"><span>{Label}</span><output>{Shown}</output></div>;
}

// ---------------------------------------------------------------------------------------------------- inspector pages

function PresetPicker({ Chosen, Assign, Cities = true })
{
  return (
    <div className="bg-presets">
      {Categories.filter((Category) => Cities || Category !== "City").map((Category) => (
        <div key={Category} className="bg-preset-group">
          <small>{Category.toUpperCase()}</small>
          <div className="bg-preset-row">
            {PresetKeys.filter((Key) => Presets[Key].Category === Category).map((Key) => (
              <button key={Key} type="button" data-preset={Key} className={"bg-preset" + (Key === Chosen ? " on" : "")} title={Presets[Key].Note} onClick={() => Assign(Key)}>
                <strong>{Presets[Key].Label}</strong>
                <span>{Presets[Key].Note}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SeedField({ Seed, Assign })
{
  return (
    <div className="bg-seed">
      <label className="field">
        <span>Seed</span>
        <div className="bg-seed-row">
          <input aria-label="Seed" type="number" min={1} value={Seed} onChange={(Event) => Assign(Math.max(1, Math.round(+Event.target.value || 1)))} />
          <button type="button" aria-label="Reroll" onClick={() => Assign(1 + Math.floor(Math.random() * 99990))}><Dices size={14} /> Reroll</button>
        </div>
      </label>
    </div>
  );
}

function BuildingInspector({ Building, Document, AssignDocument, Single })
{
  const Overrides = (Document.Overrides && Document.Overrides[Building.Index]) || {};
  const Specification = Building.Specification;
  const Assign = (Key, Next) => AssignDocument((Previous) => ({ ...Previous, Overrides: { ...Previous.Overrides, [Building.Index]: { ...(Previous.Overrides[Building.Index] || {}), [Key]: Next } } }));
  const Clear = (Keys) => AssignDocument((Previous) =>
  {
    const Next = { ...(Previous.Overrides[Building.Index] || {}) };
    for (const Key of Keys) delete Next[Key];
    return { ...Previous, Overrides: { ...Previous.Overrides, [Building.Index]: Next } };
  });
  const Counts = Building.Counts;
  const Preset = Presets[Building.Preset];
  const Stair = Building.Readings.Stair[0];
  const PresetPage = (
    <>
      <section className="property-card">
        <h3>Preset</h3>
        <PresetPicker Chosen={Single ? Document.Preset : Building.Preset} Cities={Single} Assign={(Key) => (Single ? AssignDocument({ Preset: Key, Seed: Document.Seed, Overrides: {} }) : Assign("Preset", Key))} />
        <SeedField Seed={Single ? Document.Seed : Building.Seed} Assign={(Seed) => (Single ? AssignDocument((Previous) => ({ ...Previous, Seed })) : Assign("Seed", Seed))} />
        <p className="bg-hint">Edited fields are marked and survive a reroll. {Object.keys(Overrides).filter((Key) => Key !== "Preset" && Key !== "Seed").length} edited.</p>
        <button type="button" className="bg-wide" onClick={() => Clear(Object.keys(Overrides).filter((Key) => Key !== "Preset" && Key !== "Seed"))}><RotateCcw size={13} /> Clear edits</button>
      </section>
      <section className="property-card">
        <h3>Summary</h3>
        <Readout Label="Height to roof" Shown={`${Building.Height.toFixed(1)} m`} />
        <Readout Label="Levels" Shown={`Ground + ${Specification.Levels}${Building.Levels.some((Level) => Level.Role === "Attic") ? " + attic" : ""}${Building.Levels.some((Level) => Level.Role === "Penthouse") ? " + penthouse" : ""}`} />
        <Readout Label="Frontage × depth" Shown={`${Building.Width.toFixed(1)} × ${Building.Depth.toFixed(1)} m`} />
        <Readout Label="Windows · doors" Shown={`${Counts.Windows} · ${Counts.Doors}`} />
        <Readout Label="Balconies · shop units" Shown={`${Counts.Balconies} · ${Counts.Shops}`} />
        <Readout Label="Stair" Shown={Stair ? `${Specification.Stair} · ${Math.round(Stair.Riser * 1000)} mm risers · ${Math.round(Stair.Pitch)}°` : "No room for a stair shaft"} />
        <Readout Label="Risers in the building" Shown={Counts.Risers} />
        <Readout Label="Triangles" Shown={Building.Triangles.toLocaleString()} />
      </section>
    </>
  );
  const FieldPages = Pages.map((Page) =>
  {
    const Own = Fields.filter((Field) => Field.Page === Page);
    const Edited = Own.filter((Field) => Overrides[Field.Key] !== undefined).length;
    return {
      Id: Page.toLowerCase(), Label: PageLabels[Page],
      Content: (
        <section className="property-card" data-page={Page}>
          <h3>{Page}{Edited ? <small className="bg-edited">{Edited} edited</small> : null}</h3>
          {Own.map((Field) => <FieldControl key={Field.Key} Field={Field} Specification={Specification} Overrides={Overrides} Assign={Assign} />)}
          {Edited > 0 && <button type="button" className="bg-wide" onClick={() => Clear(Own.map((Field) => Field.Key))}><RotateCcw size={13} /> Reset {Page.toLowerCase()}</button>}
        </section>
      ),
    };
  });
  return (
    <div className="specialized-inspector bg-inspector">
      <header className="inspector-heading">
        <div className="breadcrumbs">Inspector / Building / No. {Building.Number}</div>
        <h1>{Preset ? Preset.Label : Building.Preset}</h1>
        <p className="eyebrow">{Preset ? Preset.Note : ""} · seed {Building.Seed}</p>
      </header>
      <InspectorTabs Owner={"building-" + Building.Index} Look="numbered" Pages={[{ Id: "preset", Label: "Preset", Content: PresetPage }, ...FieldPages]} />
    </div>
  );
}

function LevelInspector({ Building, Level, Row, Document, AssignDocument })
{
  const Edits = (((Document.Overrides || {})[Building.Index] || {}).LevelEdits || {})[Level.Index] || {};
  const Specification = Building.Specification;
  const Assign = (Key, Next) => AssignDocument((Previous) =>
  {
    const Own = Previous.Overrides[Building.Index] || {};
    const LevelEdits = { ...(Own.LevelEdits || {}) };
    const Mine = { ...(LevelEdits[Level.Index] || {}) };
    if (Next === "As building") delete Mine[Key];
    else Mine[Key] = Next;
    LevelEdits[Level.Index] = Mine;
    return { ...Previous, Overrides: { ...Previous.Overrides, [Building.Index]: { ...Own, LevelEdits } } };
  });
  const Reading = Building.Readings.Stair.find((Entry) => Entry.Level === Level.Index);
  return (
    <div className="specialized-inspector bg-inspector">
      <header className="inspector-heading">
        <div className="breadcrumbs">Inspector / {Presets[Building.Preset]?.Label} / Level</div>
        <h1>{Row.Label}</h1>
        <p className="eyebrow">{Row.Note}</p>
      </header>
      <section className="property-card">
        <h3>This level</h3>
        <Readout Label="Floor level" Shown={`+${Level.Y.toFixed(2)} m`} />
        <Readout Label="Floor to floor" Shown={`${Level.Height.toFixed(2)} m`} />
        <Readout Label="Role" Shown={Level.Role} />
        {Reading && <Readout Label="Stair to the next level" Shown={`${Reading.Risers} risers × ${Math.round(Reading.Riser * 1000)} mm · going 280 mm`} />}
      </section>
      {Level.Role === "Typical" && (
        <section className="property-card">
          <h3>Level edits</h3>
          <p className="bg-hint">Give one level its own windows, balconies or railings — a noble floor, a loggia level, a glazed top floor.</p>
          <Choice Key_="Window" Label="Window" Shown={Edits.Window || "As building"} Choices={["As building", ...Options.Window]} Assign={(Next) => Assign("Window", Next)} Changed={!!Edits.Window} />
          <Choice Key_="Balcony" Label="Balconies" Shown={Edits.Balcony || "As building"} Choices={["As building", ...Options.Balcony]} Assign={(Next) => Assign("Balcony", Next)} Changed={!!Edits.Balcony} />
          <Choice Key_="Railing" Label="Railing" Shown={Edits.Railing || "As building"} Choices={["As building", ...Options.Railing]} Assign={(Next) => Assign("Railing", Next)} Changed={!!Edits.Railing} />
          <Readout Label="Building default" Shown={`${Specification.Window} · ${Specification.Balcony} · ${Specification.Railing}`} />
        </section>
      )}
    </div>
  );
}

function PartInspector({ Row, Building })
{
  return (
    <div className="specialized-inspector bg-inspector">
      <header className="inspector-heading">
        <div className="breadcrumbs">Inspector / {Building ? Presets[Building.Preset]?.Label : "Street"} / Part</div>
        <h1>{Row.Label}</h1>
        <p className="eyebrow">{Row.Note || "—"}</p>
      </header>
      <section className="property-card">
        <h3>Part</h3>
        <Readout Label="Outliner path" Shown={Row.Id.replace(/^Street\//, "")} />
        {Building && <Readout Label="Building" Shown={`No. ${Building.Number} · ${Building.Street}`} />}
        <p className="bg-hint">Hide parts with the eye in the Outliner to look inside: hide a facade to see the rooms, the stair and the lift behind it.</p>
      </section>
    </div>
  );
}

function StreetInspector({ Built, Document, AssignDocument, Time, AssignTime, Section, AssignSection })
{
  const City = Built.City;
  return (
    <div className="specialized-inspector bg-inspector">
      <header className="inspector-heading">
        <div className="breadcrumbs">Inspector / Street</div>
        <h1>{Built.Street}</h1>
        <p className="eyebrow">{Presets[Document.Preset]?.Label} · seed {Document.Seed}</p>
      </header>
      <InspectorTabs Owner="street" Look="numbered" Pages={[
        {
          Id: "generate", Label: "Generate", Content: (
            <section className="property-card">
              <h3>Preset</h3>
              <PresetPicker Chosen={Document.Preset} Assign={(Key) => AssignDocument({ Preset: Key, Seed: Document.Seed, Overrides: {} })} />
              <SeedField Seed={Document.Seed} Assign={(Seed) => AssignDocument((Previous) => ({ ...Previous, Seed }))} />
            </section>
          ),
        },
        {
          Id: "street", Label: "Street", Content: (
            <section className="property-card">
              <h3>Street</h3>
              <Readout Label="Buildings" Shown={Built.Buildings.length} />
              <Readout Label="Frontage" Shown={`${Built.Total.toFixed(1)} m`} />
              <Readout Label="Tallest" Shown={`${Math.max(...Built.Buildings.map((Building) => Building.Height)).toFixed(1)} m`} />
              <Readout Label="Triangles" Shown={Built.Triangles.toLocaleString()} />
              {City && Built.Buildings.map((Building) => <Readout key={Building.Key} Label={`No. ${Building.Number}`} Shown={Presets[Building.Preset]?.Label} />)}
            </section>
          ),
        },
        {
          Id: "view", Label: "View", Content: (
            <section className="property-card">
              <h3>View</h3>
              <Choice Key_="Time" Label="Time of day" Shown={Time} Choices={Object.keys(Times)} Assign={AssignTime} />
              <Switch Key_="Section" Label="Section cut" Shown={Section.On} Assign={(On) => AssignSection((Previous) => ({ ...Previous, On }))} />
              <Slider Field={{ Key: "SectionHeight", Label: "Cut height", Minimum: 1, Maximum: Math.max(10, Math.ceil(Built.Summit)), Decimals: 1, Unit: "m" }} Shown={Section.Height} Assign={(Height) => AssignSection((Previous) => ({ ...Previous, Height, On: true }))} />
            </section>
          ),
        },
      ]} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------- viewport

function Viewport({ Built, Time, Section, Selected, Hidden, Pick, Aim, Busy })
{
  const Canvas = useRef(null);
  const Viewer = useRef(null);
  const Aimed = useRef("");
  useEffect(() =>
  {
    const View = new Stage(Canvas.current, { background: Times.Day.Sky, grid: false, shadows: true });
    View.ground.visible = false;
    View.renderer.localClippingEnabled = true;
    View.sun.shadow.mapSize.set(2048, 2048);
    View.sun.shadow.normalBias = 0.02;
    Viewer.current = View;
    window.BuildingViewer = View;
  }, []);
  // Content.
  useEffect(() =>
  {
    const View = Viewer.current;
    if (!View || !Built) return;
    Built.Root.traverse((Object_) => { if (Object_.userData.PartId) Object_.userData.componentId = "Street/" + Object_.userData.PartId; });
    View.setContent(Built.Root);
    const Key = Aim;
    if (Aimed.current !== Key)
    {
      Aimed.current = Key;
      View.frame(Built.Box, { yaw: 28, pitch: 14, animate: true });
    }
    Light(View, Built, Time);
  }, [Built]);
  useEffect(() => { if (Viewer.current && Built) Light(Viewer.current, Built, Time); }, [Time]);
  // Section cut.
  useEffect(() =>
  {
    const Planes = Built?.Library.Clipping;
    if (!Planes) return;
    Planes.length = 0;
    if (Section.On) Planes.push(new THREE.Plane(new THREE.Vector3(0, -1, 0), Section.Height));
    for (const Surface of Built.Library.Glowing) Surface.clippingPlanes = Planes;
  }, [Built, Section.On, Section.Height]);
  // Visibility.
  useEffect(() =>
  {
    if (!Built) return;
    const Off = Object.keys(Hidden).filter((Id) => Hidden[Id]);
    for (const [Part, Group] of Built.Parts)
    {
      const Full = "Street/" + Part;
      Group.visible = !Off.some((Id) => Full === Id || Full.startsWith(Id + "/"));
    }
  }, [Built, Hidden]);
  // Selection outline.
  useEffect(() =>
  {
    const View = Viewer.current;
    if (!View || !Built) return;
    if (!Selected || Selected === "Street") { View.setOverlay(null); return; }
    const Box = new THREE.Box3();
    for (const [Part, Group] of Built.Parts) if (("Street/" + Part === Selected || ("Street/" + Part).startsWith(Selected + "/")) && Group.visible) Box.expandByObject(Group);
    if (Box.isEmpty()) { View.setOverlay(null); return; }
    const Outline = new THREE.Box3Helper(Box, new THREE.Color("#ffb454"));
    Outline.userData.debug = true;
    View.setOverlay(Outline);
  }, [Built, Selected, Hidden]);
  const Down = useRef(null);
  return (
    <div className="bg-viewport" onPointerDown={(Event) => (Down.current = [Event.clientX, Event.clientY])} onPointerUp={(Event) =>
    {
      if (!Down.current || Math.hypot(Event.clientX - Down.current[0], Event.clientY - Down.current[1]) > 4 || Event.button !== 0) return;
      const Hit = Viewer.current?.pick(Event.clientX, Event.clientY);
      Pick(Hit ? Hit.componentId : null);
    }}>
      <canvas ref={Canvas} aria-label="Building viewport" />
      {Busy && <div className="bg-busy">Constructing…</div>}
    </div>
  );
}

function Light(View, Built, Time)
{
  const Look = Times[Time];
  View.scene.background = new THREE.Color(Look.Sky);
  View.scene.fog = new THREE.Fog(Look.Sky, 220, 900);
  View.renderer.toneMappingExposure = Look.Exposure;
  View.scene.traverse((Object_) => { if (Object_.isHemisphereLight) Object_.intensity = Look.Hemi; });
  const Sphere = Built.Box.getBoundingSphere(new THREE.Sphere());
  const Radius = Math.max(12, Sphere.radius);
  const Azimuth = THREE.MathUtils.degToRad(Look.Azimuth), Elevation = THREE.MathUtils.degToRad(Look.Elevation);
  const Reach = Radius * 3;
  View.sun.color.set(Look.Sun);
  View.sun.intensity = Look.SunStrength;
  View.sun.position.set(Sphere.center.x + Math.sin(Azimuth) * Math.cos(Elevation) * Reach, Sphere.center.y + Math.sin(Elevation) * Reach, Sphere.center.z + Math.cos(Azimuth) * Math.cos(Elevation) * Reach);
  View.sun.target.position.copy(Sphere.center);
  const Camera = View.sun.shadow.camera;
  const Size = Radius * 1.4;
  Object.assign(Camera, { left: -Size, right: Size, top: Size, bottom: -Size, near: 1, far: Reach * 2.5 });
  Camera.updateProjectionMatrix();
  Built.Library.AssignGlow(Look.Glow);
}

// ---------------------------------------------------------------------------------------------------- workspace

const Saved = (() => { try { return JSON.parse(localStorage.getItem("BuildingGenerator.Document") || "null"); } catch { return null; } })();

function Workspace()
{
  const Library = useMemo(() => new SurfaceLibrary(), []);
  const [Document, AssignDocument] = useState(() => Saved && Presets[Saved.Preset] ? Saved : { Preset: "BrickTenement", Seed: 7, Overrides: {} });
  const [Time, AssignTime] = useState("Day");
  const [Section, AssignSection] = useState({ On: false, Height: 8 });
  const [Selected, Select] = useState("Street/B0");
  const [Hidden, AssignHidden] = useState({});
  const [Collapsed, Collapse] = useState({});
  const [Query, AssignQuery] = useState("");
  const [Built, AssignBuilt] = useState(null);
  const [Busy, AssignBusy] = useState(true);
  const [Fault, AssignFault] = useState("");
  const [Took, AssignTook] = useState(0);
  useEffect(() =>
  {
    localStorage.setItem("BuildingGenerator.Document", JSON.stringify(Document));
    AssignBusy(true);
    const Timer = setTimeout(() =>
    {
      const Start = performance.now();
      try
      {
        const Next = ConstructDocument(Library, Document);
        Next.Library = Library;
        AssignBuilt(Next);
        AssignFault("");
      }
      catch (Problem)
      {
        console.error(Problem);
        AssignFault(String(Problem && Problem.message || Problem));
      }
      AssignTook(Math.round(performance.now() - Start));
      AssignBusy(false);
    }, 16);
    return () => clearTimeout(Timer);
  }, [Document]);
  const Rows = useMemo(() => (Built ? CollectRows(Built) : []), [Built]);
  const Parents = useMemo(() => new Set(Rows.map((Row) => Row.Parent).filter(Boolean)), [Rows]);
  // Levels start folded on tall buildings so the outliner stays readable.
  useEffect(() =>
  {
    if (!Built) return;
    Collapse((Previous) =>
    {
      const Next = { ...Previous };
      for (const Row of Rows) if (Row.Depth >= 2 && Parents.has(Row.Id) && Next[Row.Id] === undefined) Next[Row.Id] = true;
      if (Built.Buildings.length > 1) for (const Row of Rows) if (Row.Depth === 1 && Next[Row.Id] === undefined) Next[Row.Id] = Row.Id !== "Street/B0";
      return Next;
    });
  }, [Rows]);
  const Shown = useMemo(() =>
  {
    const Needle = Query.trim().toLowerCase();
    if (Needle) return Rows.filter((Row) => (Row.Label + " " + Row.Note).toLowerCase().includes(Needle));
    return Rows.filter((Row) =>
    {
      let Parent = Row.Parent;
      while (Parent) { if (Collapsed[Parent]) return false; Parent = Parent.includes("/") ? Parent.slice(0, Parent.lastIndexOf("/")) : null; }
      return true;
    });
  }, [Rows, Collapsed, Query]);
  const Chosen = Rows.find((Row) => Row.Id === Selected) || Rows[0];
  const BuildingOf = (Id) => { const Match = /^Street\/(B\d+)/.exec(Id || ""); return Match && Built ? Built.Buildings.find((Building) => Building.Key === Match[1]) : null; };
  const Owner = BuildingOf(Chosen?.Id);
  const LevelOf = (Id) => { const Match = /^Street\/B\d+\/L(\d+)$/.exec(Id || ""); return Match && Owner ? Owner.Levels.find((Level) => Level.Index === +Match[1]) : null; };
  const Choose = (Id) =>
  {
    if (!Id) return;
    Select(Id);
    // Open the parents of a row picked in the viewport.
    const Segments = Id.split("/");
    Collapse((Previous) => { const Next = { ...Previous }; for (let Cut = 1; Cut < Segments.length; Cut++) Next[Segments.slice(0, Cut).join("/")] = false; return Next; });
    requestAnimationFrame(() => document.querySelector(`[data-outliner-row="${CSS.escape(Id)}"]`)?.scrollIntoView({ block: "nearest" }));
  };
  const Visible = Rows.filter((Row) => !Hidden[Row.Id]).length;
  const Single = Built && !Built.City;
  const Aim = `${Document.Preset}:${Document.Seed}`;
  let Body = null;
  if (!Built || !Chosen) Body = <div className="empty-dock">Constructing…</div>;
  else if (Chosen.Id === "Street") Body = <StreetInspector Built={Built} Document={Document} AssignDocument={AssignDocument} Time={Time} AssignTime={AssignTime} Section={Section} AssignSection={AssignSection} />;
  else if (Owner && /^Street\/B\d+$/.test(Chosen.Id)) Body = <BuildingInspector key={Owner.Key + Document.Preset} Building={Owner} Document={Document} AssignDocument={AssignDocument} Single={Single} />;
  else if (Owner && LevelOf(Chosen.Id)) Body = <LevelInspector Building={Owner} Level={LevelOf(Chosen.Id)} Row={Chosen} Document={Document} AssignDocument={AssignDocument} />;
  else Body = <PartInspector Row={Chosen} Building={Owner} />;
  return (
    <main className="workspace bg-workspace" style={{ "--left": "330px", "--right": "390px" }}>
      <section className="dock left" aria-label="Left editor dock">
        <div className="tab-strip"><div className="document-tab active">Outliner</div></div>
        <div className="outliner-heading">
          <h1>Outliner</h1>
          <small>Building Generator · {Rows.length} nodes</small>
        </div>
        <div className="stats">
          <button type="button" onClick={() => AssignHidden({})}><span className="status-disc"><Check size={14} /></span><small>Visible</small><strong>{Visible}</strong></button>
          <button type="button" onClick={() => AssignHidden(Object.fromEntries(Rows.filter((Row) => /\/Facade$/.test(Row.Id)).map((Row) => [Row.Id, true])))} title="Hide every facade to look inside"><span className="muted-disc">△</span><small>Hidden</small><strong>{Rows.length - Visible}</strong></button>
        </div>
        <div className="outliner-search">
          <label><Search size={15} /><input aria-label="Search outliner" placeholder="Search" value={Query} onChange={(Event) => AssignQuery(Event.target.value)} /></label>
        </div>
        <div className="outliner-rows" role="tree" aria-label="Building outliner">
          {Shown.map((Row) =>
          {
            const Symbol = Symbols[Row.Symbol] || LayoutGrid;
            const Off = !!Hidden[Row.Id];
            const Open = Parents.has(Row.Id);
            return (
              <div key={Row.Id} role="treeitem" tabIndex={0} data-outliner-row={Row.Id} aria-selected={Selected === Row.Id} aria-expanded={Open ? !Collapsed[Row.Id] : undefined}
                className={"outliner-row " + (Selected === Row.Id ? "selected " : "") + (Off ? "hidden-row" : "")} style={{ "--depth": Math.min(4, Row.Depth) }}
                onClick={() => Select(Row.Id)} onDoubleClick={() => Open && Collapse((Previous) => ({ ...Previous, [Row.Id]: !Previous[Row.Id] }))}
                onKeyDown={(Event) =>
                {
                  if (Event.key === "ArrowRight") Collapse((Previous) => ({ ...Previous, [Row.Id]: false }));
                  if (Event.key === "ArrowLeft") Collapse((Previous) => ({ ...Previous, [Row.Id]: true }));
                  if (Event.key === "Enter") Select(Row.Id);
                }}>
                <button type="button" className={"row-disclosure " + (Open ? "" : "empty")} aria-label={"Expand " + Row.Label} style={{ transform: Collapsed[Row.Id] ? "rotate(-90deg)" : undefined }}
                  onClick={(Event) => { Event.stopPropagation(); Collapse((Previous) => ({ ...Previous, [Row.Id]: !Previous[Row.Id] })); }}><ChevronDown size={12} /></button>
                <span className="bg-row-symbol"><Symbol size={15} strokeWidth={1.6} /></span>
                <div className="row-identity">
                  <span className="row-name">{Row.Label}</span>
                  <small title={Row.Note}>{Row.Note}</small>
                </div>
                <button type="button" className="visibility" aria-label={"Toggle " + Row.Label + " visibility"} onClick={(Event) => { Event.stopPropagation(); AssignHidden((Previous) => ({ ...Previous, [Row.Id]: !Previous[Row.Id] })); }}>
                  {Off ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
            );
          })}
        </div>
        <footer className="outliner-footer">
          <span><small>TRIANGLES</small><b>{Built ? (Built.Triangles / 1000).toFixed(0) + "k" : "—"}</b></span>
          <span><small>BUILD</small><b>{Took} <em>ms</em></b></span>
        </footer>
      </section>
      <section className="dock centre" aria-label="Centre editor dock">
        <div className="tab-strip"><div className="document-tab active">Viewport</div></div>
        <div className="viewport-toolbar" role="toolbar" aria-label="Viewport tools">
          <div className="viewport-heading-row">
            <div className="viewport-identity">
              <span className="bg-row-symbol large"><Building2 size={18} strokeWidth={1.5} /></span>
              <div>
                <strong>{Built ? Built.Street : "Street"}</strong>
                <span>{Built ? `${Presets[Document.Preset]?.Label} · ${Built.Buildings.length} building${Built.Buildings.length > 1 ? "s" : ""} · seed ${Document.Seed}` : ""}</span>
              </div>
              <span className="viewport-preview-badge" title="Generated in the browser">PREVIEW</span>
            </div>
            <div className="viewport-modes" role="group" aria-label="Time of day">
              {Object.entries(Times).map(([Key, Look]) =>
              {
                const Symbol = Look.Symbol;
                return <button key={Key} type="button" aria-pressed={Time === Key} className={Time === Key ? "active" : ""} onClick={() => AssignTime(Key)}><Symbol size={13} /><span>{Look.Label}</span></button>;
              })}
            </div>
          </div>
          <div className="bg-tools">
            <button type="button" aria-label="Reroll seed" onClick={() => AssignDocument((Previous) => ({ ...Previous, Seed: 1 + Math.floor(Math.random() * 99990) }))}><Dices size={14} /> Reroll</button>
            <button type="button" aria-label="Focus selection" onClick={() =>
            {
              const View = window.BuildingViewer;
              if (!View || !Built) return;
              const Box = new THREE.Box3();
              for (const [Part, Group] of Built.Parts) if (("Street/" + Part).startsWith(Selected) && Group.visible) Box.expandByObject(Group);
              View.frame(Box.isEmpty() ? Built.Box : Box, { keepAngle: true });
            }}><Focus size={14} /> Focus</button>
            <button type="button" aria-pressed={Section.On} className={Section.On ? "on" : ""} onClick={() => AssignSection((Previous) => ({ ...Previous, On: !Previous.On }))}><Scissors size={14} /> Section</button>
            {Section.On && Built && (
              <div className="slider-pill bg-cut">
                <div className="split-value"><input aria-label="Cut height amount" type="number" step={0.1} value={Section.Height} onChange={(Event) => AssignSection((Previous) => ({ ...Previous, Height: +Event.target.value }))} /><small>m</small></div>
                <input aria-label="Cut height" type="range" min={1} max={Math.ceil(Built.Summit)} step={0.1} value={Section.Height} style={{ "--fill": `${(100 * (Section.Height - 1)) / (Math.ceil(Built.Summit) - 1)}%` }} onChange={(Event) => AssignSection((Previous) => ({ ...Previous, Height: +Event.target.value }))} />
              </div>
            )}
            <span className="bg-preset-quick">
              <Hash size={13} />
              <select aria-label="Preset" value={Document.Preset} onChange={(Event) => AssignDocument({ Preset: Event.target.value, Seed: Document.Seed, Overrides: {} })}>
                {Categories.map((Category) => <optgroup key={Category} label={Category}>{PresetKeys.filter((Key) => Presets[Key].Category === Category).map((Key) => <option key={Key} value={Key}>{Presets[Key].Label}</option>)}</optgroup>)}
              </select>
            </span>
          </div>
        </div>
        <Viewport Built={Built} Time={Time} Section={Section} Selected={Selected} Hidden={Hidden} Pick={Choose} Aim={Aim} Busy={Busy} />
        {Fault && <div className="bg-fault">Construction failed: {Fault}</div>}
      </section>
      <section className="dock right" aria-label="Right editor dock">
        <div className="tab-strip"><div className="document-tab active">Inspector</div></div>
        <div className="inspector-scroll" key={Chosen ? Chosen.Id : "none"}>{Body}</div>
        <footer className="inspector-footer">
          <span>{Chosen ? Chosen.Label : ""}</span>
          <span>Building Generator</span>
        </footer>
      </section>
    </main>
  );
}

createRoot(document.getElementById("Editor")).render(<Workspace />);

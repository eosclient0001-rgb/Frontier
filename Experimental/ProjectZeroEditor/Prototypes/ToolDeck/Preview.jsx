//============================================================================================================================================
//                                                                PREVIEW.JSX
//============================================================================================================================================
// 🧩 Standalone preview of the tool deck inside a Project Zero editor viewport dock. From the top: the level switcher (Edit · Sim · Play
// beside it), the Construct row, the heading naming the selected object, the deck, then a viewport that echoes the active tool and
// shows the workspace's debug view. The Outliner selects objects; the prototype strip at the bottom narrows the dock (editor width
// with side docks, full width, compact) to show how groups fold into stacks.

import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Pencil, FlaskConical, Play, Box, ChevronDown, Columns2, ChartColumn, LayoutGrid, Command as Cue, PanelsLeftRight, Check, Car, CarFront,
  Truck, Cloud, Sun, Mountain, Milestone, Disc, Spline, Warehouse, Sprout, Fuel, Landmark, Lamp, Container, Waves, Triangle, Wind, Ship, Forklift,
  Plus,
} from "lucide-react";
import { ToolDeck } from "./ToolDeck.jsx";
import { Workspaces } from "./Decks.js";
import "./TyrePlugin.js";
import "./Preview.css";

const Widths = [
  { Key: "editor", Label: "Editor · side docks", Note: "Outliner 330 · Inspector 390" },
  { Key: "full", Label: "Full width", Note: "Viewport only" },
  { Key: "compact", Label: "Compact", Note: "Narrow dock, 620 px" },
];

const O = (Name, Kind, Symbol) => ({ Name, Kind, Symbol });
const Levels = [
  { Key: "original", Name: "Original scene", Objects: [
    O("Rally hatchback", "Vehicle", Car), O("Pickup truck", "Vehicle", Truck), O("Delivery van", "Vehicle", CarFront), O("Atmosphere", "Sky", Cloud),
    O("Sun", "Light", Sun), O("Ground", "Landscape", Mountain), O("Start gantry", "Prop", Milestone), O("Tyre wall", "Prop", Disc),
  ] },
  { Key: "desert", Name: "Desert circuit", Objects: [
    O("Dune buggy", "Vehicle", Car), O("Support truck", "Vehicle", Truck), O("Atmosphere", "Sky", Cloud), O("Sun", "Light", Sun),
    O("Dunes", "Landscape", Mountain), O("Racing line", "Spline", Spline), O("Grandstand", "Prop", Landmark), O("Pit garage", "Prop", Warehouse),
    O("Scrub", "Foliage", Sprout), O("Fuel drums", "Prop", Fuel), O("Checkpoint arch", "Prop", Milestone),
  ] },
  { Key: "harbour", Name: "Harbour at night", Objects: [
    O("Police cruiser", "Vehicle", CarFront), O("Taxi", "Vehicle", Car), O("Forklift", "Vehicle", Forklift), O("Ferry", "Vehicle", Ship),
    O("Night sky", "Sky", Cloud), O("Quay lamps", "Light", Lamp), O("Quay", "Landscape", Mountain), O("Containers", "Prop", Container),
    O("Harbour water", "Fluid", Waves), O("Gantry crane", "Prop", Landmark),
  ] },
  { Key: "proving", Name: "Proving ground", Objects: [
    O("Test sedan", "Vehicle", Car), O("Atmosphere", "Sky", Cloud), O("Sun", "Light", Sun), O("Skid pad", "Landscape", Mountain),
    O("Cones", "Prop", Triangle), O("Crosswind fan", "Force field", Wind),
  ] },
];
const Summary = (Level) =>
{
  const Vehicles = Level.Objects.filter((Each) => Each.Kind === "Vehicle").length;
  return `${Vehicles} vehicle${Vehicles === 1 ? "" : "s"} · ${Level.Objects.length} objects`;
};

// The level dropdown under the scene header: every level with its summary; the open one is ticked.
function LevelSwitcher({ Current, Choose, Close })
{
  const Inside = useRef(null);
  useEffect(() =>
  {
    const Press = (Event) => { if (!Inside.current?.contains(Event.target) && !Event.target.closest?.(".pv-level")) Close(); };
    const Key = (Event) => { if (Event.key === "Escape") Close(); };
    addEventListener("pointerdown", Press, true);
    addEventListener("keydown", Key);
    return () => { removeEventListener("pointerdown", Press, true); removeEventListener("keydown", Key); };
  }, []);
  return (
    <div className="pv-levels" ref={Inside} role="listbox" aria-label="Levels">
      <h4>Levels</h4>
      {Levels.map((Level) => (
        <button key={Level.Key} type="button" role="option" aria-selected={Level.Key === Current} className={"pv-level-row" + (Level.Key === Current ? " current" : "")} onClick={() => { Choose(Level.Key); Close(); }}>
          <Box size={14} strokeWidth={1.6} />
          <span><strong>{Level.Name}</strong><small>{Summary(Level)}</small></span>
          {Level.Key === Current && <Check size={13} />}
        </button>
      ))}
      <button type="button" className="pv-level-row pv-level-new" disabled><Plus size={14} /><span><strong>New level</strong><small>Not part of this prototype</small></span></button>
    </div>
  );
}

function Outliner({ Level, Selected, Select })
{
  return (
    <div className="pv-outliner" role="tree" aria-label={Level.Name}>
      <header><span>{Level.Name}</span><small>{Level.Objects.length}</small></header>
      {Level.Objects.map((Each) =>
      {
        const Symbol = Each.Symbol;
        const Chosen = Each.Name === Selected;
        return (
          <button key={Each.Name} type="button" role="treeitem" aria-selected={Chosen} className={"pv-row" + (Chosen ? " chosen" : "")} onClick={() => Select(Chosen ? null : Each.Name)}>
            <Symbol size={13} strokeWidth={1.6} />
            <span>{Each.Name}</span>
            <small>{Each.Kind}</small>
          </button>
        );
      })}
      <p className="pv-note">Click an object to select it · click again to clear</p>
    </div>
  );
}

function Viewport({ Last, Workspace, Debug, Selection })
{
  const Symbol = Last?.Symbol || Workspace.Symbol;
  return (
    <div className="pv-viewport">
      <div className="pv-floor" />
      <div className="pv-echo" key={(Last?.Workspace || Workspace.Key) + (Last?.Tool || "")}>
        <Symbol size={46} strokeWidth={1.1} />
        <strong>{Last ? Last.Label : Workspace.Label}</strong>
        <span>{Last ? `${Last.Kind === "Command" ? "Ran" : Last.Kind === "Toggle" ? "Switched" : "Active tool"} · ${Workspace.Label}` : Workspace.Note}</span>
      </div>
      <div className="pv-corner">Perspective · {Selection ? Selection.Name : "Nothing selected"}</div>
      {Debug && <div className="pv-debug"><i />Debug · {Debug}</div>}
    </div>
  );
}

function Preview()
{
  const [Width, AssignWidth] = useState("editor");
  const [Last, AssignLast] = useState(null);
  const [Current, AssignCurrent] = useState("Scene");
  const [Debug, AssignDebug] = useState(null);
  const [LevelKey, AssignLevelKey] = useState("original");
  const [Selections, AssignSelections] = useState({ original: "Atmosphere" });
  const [Switching, AssignSwitching] = useState(false);
  const Workspace = Workspaces.find((Each) => Each.Key === Current) || Workspaces[0];
  const Level = Levels.find((Each) => Each.Key === LevelKey);
  const Selected = Level.Objects.find((Each) => Each.Name === Selections[LevelKey]) || null;
  const Select = (Name) => AssignSelections((Previous) => ({ ...Previous, [LevelKey]: Name }));
  const Report = (Event) =>
  {
    if (Event.Kind === "Workspace") { AssignCurrent(Event.Workspace); AssignDebug(Event.Debug); AssignLast(null); return; }
    if (Event.Kind === "Debug") { AssignDebug(Event.Debug); return; }
    const Group = Workspaces.find((Each) => Each.Key === Event.Workspace)?.Groups.find((Each) => Each.Key === Event.Group);
    const Tool = Group?.Tools.find((Each) => Each.Key === Event.Tool);
    AssignLast({ ...Event, Symbol: Tool?.Symbol });
  };
  return (
    <div className={"pv-shell pv-" + Width}>
      <div className="pv-editor">
        {Width === "editor" && <aside className="pv-dock pv-left"><div className="pv-tab">Outliner</div><Outliner Level={Level} Selected={Selected?.Name} Select={Select} /></aside>}
        <section className="pv-dock pv-centre">
          <div className="pv-tab">Viewport</div>
          <header className="pv-scene">
            <button type="button" className={"pv-level" + (Switching ? " open" : "")} aria-haspopup="listbox" aria-expanded={Switching} onClick={() => AssignSwitching(!Switching)} title="Switch level">
              <span className="pv-scene-symbol"><Box size={16} strokeWidth={1.6} /></span>
              <span className="pv-level-text"><strong>{Level.Name}</strong><small>{Summary(Level)}</small></span>
              <ChevronDown size={13} className="pv-dim" />
            </button>
            {Switching && <LevelSwitcher Current={LevelKey} Choose={AssignLevelKey} Close={() => AssignSwitching(false)} />}
            <div className="pv-modes">
              <button type="button" className="on"><Pencil size={12} />Edit</button>
              <button type="button"><FlaskConical size={12} />Sim</button>
              <button type="button" className="pv-play"><Play size={12} />Play</button>
            </div>
          </header>
          <div className="pv-construct">
            <button type="button" className="pv-construct-button"><span className="pv-blob" />Construct<small>Ctrl+A</small></button>
            <button type="button" className="pv-square" aria-label="Fit"><LayoutGrid size={13} /></button>
            <button type="button" className="pv-perspective"><Cue size={12} />Perspective<ChevronDown size={13} /></button>
            <span className="pv-spacer" />
            <button type="button" className="pv-round" aria-label="Split"><Columns2 size={13} /></button>
            <button type="button" className="pv-round" aria-label="Statistics"><ChartColumn size={13} /></button>
            <button type="button" className="pv-round" aria-label="Layout"><PanelsLeftRight size={13} /></button>
          </div>
          <div className={"pv-heading" + (Selected ? "" : " empty")}>
            <small>{Selected ? Selected.Kind.toUpperCase() : "NOTHING SELECTED"}</small>
            <strong>{Selected ? Selected.Name : Level.Name}</strong>
          </div>
          <ToolDeck Report={Report} />
          <Viewport Last={Last && Last.Workspace === Workspace.Key ? Last : null} Workspace={Workspace} Debug={Debug} Selection={Selected} />
        </section>
        {Width === "editor" && <aside className="pv-dock pv-right"><div className="pv-tab">Inspector</div><div className="pv-ghost">{Array.from({ length: 6 }, (_, At) => <b key={At} />)}</div></aside>}
      </div>
      <footer className="pv-controls">
        <span className="pv-label"><i />Prototype · Tool deck · awaiting approval</span>
        <div className="pv-widths" role="group" aria-label="Dock width">
          {Widths.map((Entry) => (
            <button key={Entry.Key} type="button" className={Width === Entry.Key ? "on" : ""} aria-pressed={Width === Entry.Key} onClick={() => AssignWidth(Entry.Key)} title={Entry.Note}>{Entry.Label}</button>
          ))}
        </div>
        <span className="pv-tip">Click the workspace button (or press `) to switch · hover a tool for its hint · hold or right-click a stack · Ctrl+1…3</span>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("Preview")).render(<Preview />);

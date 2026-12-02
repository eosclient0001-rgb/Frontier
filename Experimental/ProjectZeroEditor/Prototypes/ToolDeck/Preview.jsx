//============================================================================================================================================
//                                                                PREVIEW.JSX
//============================================================================================================================================
// 🧩 Standalone preview of the tool deck inside a Project Zero editor viewport dock: the scene header (Edit · Sim · Play), the
// Construct row and the workspace heading from the editor, then the deck, then a viewport that echoes the active tool. The prototype
// strip at the bottom narrows the dock (editor width with side docks, compact) to show how groups fold into stacks.

import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { Pencil, FlaskConical, Play, Box, ChevronDown, Columns2, ChartColumn, LayoutGrid, Command as Cue, PanelsLeftRight } from "lucide-react";
import { ToolDeck } from "./ToolDeck.jsx";
import { Workspaces } from "./Decks.js";
import "./TyrePlugin.js";
import "./Preview.css";

const Widths = [
  { Key: "editor", Label: "Editor · side docks", Note: "Outliner 330 · Inspector 390" },
  { Key: "full", Label: "Full width", Note: "Viewport only" },
  { Key: "compact", Label: "Compact", Note: "Narrow dock, 620 px" },
];

function Viewport({ Last, Workspace })
{
  const Symbol = Last?.Symbol || Workspace.Symbol;
  return (
    <div className="pv-viewport" style={{ "--hue": Workspace.Hue }}>
      <div className="pv-floor" />
      <div className="pv-echo" key={(Last?.Workspace || "") + (Last?.Tool || "")}>
        <Symbol size={46} strokeWidth={1.1} />
        <strong>{Last ? Last.Label : Workspace.Label}</strong>
        <span>{Last ? `${Last.Kind === "Command" ? "Ran" : Last.Kind === "Toggle" ? "Switched" : "Active tool"} · ${Workspace.Label}` : Workspace.Note}</span>
      </div>
      <div className="pv-corner">Perspective · {Workspace.Label}</div>
    </div>
  );
}

function Preview()
{
  const [Width, AssignWidth] = useState("editor");
  const [Last, AssignLast] = useState(null);
  const [Current, AssignCurrent] = useState(() => { try { return JSON.parse(localStorage.getItem("ToolDeck.Current")) || "Scene"; } catch { return "Scene"; } });
  const Workspace = Workspaces.find((Each) => Each.Key === (Last?.Workspace || Current)) || Workspaces[0];
  const Report = (Event) =>
  {
    if (Event.Kind === "Workspace") { AssignCurrent(Event.Workspace); AssignLast(null); return; }
    const Group = Workspaces.find((Each) => Each.Key === Event.Workspace)?.Groups.find((Each) => Each.Key === Event.Group);
    const Tool = Group?.Tools.find((Each) => Each.Key === Event.Tool);
    AssignLast({ ...Event, Symbol: Tool?.Symbol });
    AssignCurrent(Event.Workspace);
  };
  return (
    <div className={"pv-shell pv-" + Width}>
      <div className="pv-editor">
        {Width === "editor" && <aside className="pv-dock pv-left"><div className="pv-tab">Outliner</div><div className="pv-ghost">{Array.from({ length: 9 }, (_, At) => <i key={At} style={{ width: `${55 + ((At * 37) % 40)}%`, marginLeft: (At % 3) * 13 }} />)}</div></aside>}
        <section className="pv-dock pv-centre">
          <div className="pv-tab">Viewport</div>
          <header className="pv-scene">
            <span className="pv-scene-symbol"><Box size={16} strokeWidth={1.6} /></span>
            <div><strong>Original scene</strong><small>3 vehicles · 8 objects</small></div>
            <ChevronDown size={13} className="pv-dim" />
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
          <div className="pv-heading">
            <small>{Workspace.Label.toUpperCase()} WORKSPACE</small>
            <strong>Atmosphere</strong>
          </div>
          <ToolDeck Report={Report} />
          <Viewport Last={Last && Last.Workspace === Workspace.Key ? Last : null} Workspace={Workspace} />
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
        <span className="pv-tip">Hover a tool for its hint · hold or right-click a stack · open “Workspaces” to pin more · try Ctrl+1…3</span>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("Preview")).render(<Preview />);

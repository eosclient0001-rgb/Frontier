//============================================================================================================================================
//                                                                PREVIEW.JSX
//============================================================================================================================================
// 🧩 Standalone preview of the editor around the tool deck. Left dock: the open workspace's own Outliner. Centre: the level switcher
// (Edit · Sim · Play beside it), the Construct row, the heading naming the selected piece, the deck, then the viewport; right-click
// in the viewport opens the current tool's panel. Right dock: the Inspector for the Outliner's selection. Each workspace keeps its
// own selection, numbers, hidden rows and layer order; the strip at the bottom narrows the dock to show how the deck folds.

import React, { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Pencil, FlaskConical, Play, Box, ChevronDown, Columns2, ChartColumn, LayoutGrid, Command as Cue, PanelsLeftRight, Check, Plus, MousePointerClick } from "lucide-react";
import { ToolDeck } from "./ToolDeck.jsx";
import { Workspaces } from "./Decks.js";
import { DockOf, Levels } from "./WorkspaceDocks.js";
import { Summary } from "./Levels.js";
import { Outliner } from "./Outliner.jsx";
import { Inspector } from "./Inspector.jsx";
import { ToolOptions } from "./ToolOptions.jsx";
import "./TyrePlugin.js";
import "./Preview.css";

const Widths = [
  { Key: "editor", Label: "Editor · side docks", Note: "Outliner 330 · Inspector 390" },
  { Key: "full", Label: "Full width", Note: "Viewport only" },
  { Key: "compact", Label: "Compact", Note: "Narrow dock, 620 px" },
];

// The level dropdown under the scene header: every level with its summary; the open one is ticked.
function LevelSwitcher({ Current, Choose, Close })
{
  const Inside = useRef(null);
  React.useEffect(() =>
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

function Viewport({ Echo, Workspace, Debug, Piece, Picked, Open })
{
  const Symbol = Echo?.Symbol || Workspace.Symbol;
  return (
    <div className="pv-viewport" onContextMenu={(Event) => { Event.preventDefault(); Open({ X: Event.clientX, Y: Event.clientY }); }}>
      <div className="pv-floor" />
      <div className="pv-echo" key={(Echo?.Workspace || Workspace.Key) + (Echo?.Tool || "") + (Echo?.Count || 0)}>
        <Symbol size={46} strokeWidth={1.1} />
        <strong>{Echo ? Echo.Label : Workspace.Label}</strong>
        <span>{Echo ? `${Echo.Mode === "Command" ? "Ran" : Echo.Mode === "Toggle" ? "Switched" : "Active tool"} · ${Workspace.Label}` : Workspace.Note}</span>
      </div>
      <div className="pv-corner">Perspective · {Piece ? Piece.Name : "Nothing selected"}{Picked && Workspace.Key !== "Scene" ? ` · ${Picked.Name}` : ""}</div>
      {Debug && <div className="pv-debug"><i />Debug · {Debug}</div>}
      <div className="pv-right-hint"><MousePointerClick size={12} />Right-click for {Echo?.Mode === "Tool" || !Echo ? "the tool's settings" : "tool settings"}</div>
    </div>
  );
}

function Preview()
{
  const Deck = useRef(null);
  const [Width, AssignWidth] = useState("editor");
  const [Current, AssignCurrent] = useState("Scene");
  const [Debug, AssignDebug] = useState(null);
  const [Echo, AssignEcho] = useState(null);
  const [Lasts, AssignLasts] = useState({});
  const [LevelKey, AssignLevelKey] = useState("original");
  const [ScenePicks, AssignScenePicks] = useState({ original: "piece:Atmosphere" });
  const [Picks, AssignPicks] = useState({});
  const [Numbers, AssignNumbers] = useState({});
  const [ToolNumbers, AssignToolNumbers] = useState({});
  const [Hidden, AssignHidden] = useState({});
  const [Orders, AssignOrders] = useState({});
  const [Switching, AssignSwitching] = useState(false);
  const [Panel, AssignPanel] = useState(null);
  const Workspace = Workspaces.find((Each) => Each.Key === Current) || Workspaces[0];
  const Level = Levels.find((Each) => Each.Key === LevelKey);
  const PieceId = ScenePicks[LevelKey];
  const Piece = PieceId?.startsWith("piece:") ? Level.Pieces.find((Each) => "piece:" + Each.Name === PieceId) : null;
  const Ctx = { Level, Selection: Piece };
  const Dock = DockOf(Workspace);
  // Rows in their saved order (layer stacks can be dragged); a moved row takes the depth of the row it was dropped on.
  const Rows = useMemo(() =>
  {
    const Fresh = Dock.Rows(Ctx);
    const Order = Orders[Workspace.Key];
    if (!Order) return Fresh;
    const Placed = Order.map((Saved) => { const Each = Fresh.find((Row) => Row.Id === Saved.Id); return Each && { ...Each, Depth: Saved.Depth }; }).filter(Boolean);
    return [...Placed, ...Fresh.filter((Row) => !Order.some((Saved) => Saved.Id === Row.Id))];
  }, [Dock, LevelKey, Orders, Workspace.Key, Piece?.Name]);
  const Scope = (RowId) => (Workspace.Key === "Scene" ? LevelKey + "/" : "") + RowId;
  const SelectedId = Workspace.Key === "Scene" ? PieceId ?? null : Picks[Workspace.Key] ?? Rows.find((Each) => !Each.Folder)?.Id;
  const Selected = Rows.find((Each) => Each.Id === SelectedId) || null;
  const Select = (RowId) =>
  {
    if (Workspace.Key === "Scene") AssignScenePicks((Previous) => ({ ...Previous, [LevelKey]: RowId }));
    else AssignPicks((Previous) => ({ ...Previous, [Workspace.Key]: RowId }));
  };
  const ReadRow = (RowId, Key, Start) =>
  {
    const Saved = Numbers[`${Workspace.Key}|${Scope(RowId)}|${Key}`];
    if (Saved !== undefined) return Saved;
    const Each = Rows.find((Row) => Row.Id === RowId);
    return Each?.Start?.[Key] ?? Start;
  };
  const WriteRow = (RowId, Key, Next) => AssignNumbers((Previous) => ({ ...Previous, [`${Workspace.Key}|${Scope(RowId)}|${Key}`]: Next }));
  const ResetRow = (RowId) => AssignNumbers((Previous) => Object.fromEntries(Object.entries(Previous).filter(([Key]) => !Key.startsWith(`${Workspace.Key}|${Scope(RowId)}|`))));
  const HiddenHere = useMemo(() => Object.fromEntries(Rows.map((Each) => [Each.Id, !!Hidden[`${Workspace.Key}|${Scope(Each.Id)}`]])), [Rows, Hidden, Workspace.Key, LevelKey]);
  const ToggleHidden = (RowId) => AssignHidden((Previous) => ({ ...Previous, [`${Workspace.Key}|${Scope(RowId)}`]: !Previous[`${Workspace.Key}|${Scope(RowId)}`] }));
  const Move = (Dragged, Target) =>
  {
    const List = Rows.map((Each) => ({ Id: Each.Id, Depth: Each.Depth }));
    const From = List.findIndex((Each) => Each.Id === Dragged);
    const [Taken] = List.splice(From, 1);
    const To = List.findIndex((Each) => Each.Id === Target);
    List.splice(To, 0, { ...Taken, Depth: List[To].Depth });
    AssignOrders((Previous) => ({ ...Previous, [Workspace.Key]: List }));
  };
  // Tool settings for the right-click panel, kept per workspace and tool.
  const [ActiveTool, AssignActiveTool] = useState(null);
  const ToolScope = ActiveTool ? `${Workspace.Key}/${ActiveTool.Group}/${ActiveTool.Tool}` : "";
  const ReadTool = (Key, Start) => ToolNumbers[`${ToolScope}/${Key}`] ?? Start;
  const WriteTool = (Key, Next) => AssignToolNumbers((Previous) => ({ ...Previous, [`${ToolScope}/${Key}`]: Next }));
  const ResetTool = () => AssignToolNumbers((Previous) => Object.fromEntries(Object.entries(Previous).filter(([Key]) => !Key.startsWith(ToolScope + "/"))));
  const Report = (Event) =>
  {
    if (Event.Topic === "Workspace") { AssignCurrent(Event.Workspace); AssignDebug(Event.Debug); AssignActiveTool(Event.Active); AssignEcho(null); AssignPanel(null); return; }
    if (Event.Topic === "Debug") { AssignDebug(Event.Debug); return; }
    const Owner = Workspaces.find((Each) => Each.Key === Event.Workspace);
    const Tool = Owner?.Groups.find((Each) => Each.Key === Event.Group)?.Tools.find((Each) => Each.Key === Event.Tool);
    if (Event.Mode === "Tool") AssignActiveTool({ Group: Event.Group, Tool: Event.Tool });
    if (Event.Mode === "Command") AssignLasts((Previous) => ({ ...Previous, [Event.Workspace]: { Group: Event.Group, Tool: Event.Tool, Label: Event.Label, Shortcut: Tool?.Shortcut } }));
    AssignEcho((Previous) => ({ ...Event, Symbol: Tool?.Symbol, Count: (Previous?.Count || 0) + 1 }));
  };
  const OpenPanel = (Spot) => { AssignActiveTool(Deck.current?.Active() ?? ActiveTool); AssignPanel(Spot); };
  const Docked = Width === "editor";
  return (
    <div className={"pv-page pv-" + Width}>
      <div className="pv-editor">
        {Docked && (
          <aside className="pv-dock pv-left">
            <div className="pv-tab">Outliner</div>
            <Outliner key={Workspace.Key + LevelKey} Dock={Dock} Ctx={Ctx} Rows={Rows} Selected={SelectedId} Select={Select} ReadRow={ReadRow} Hidden={HiddenHere} ToggleHidden={ToggleHidden} Move={Move} />
          </aside>
        )}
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
          <div className={"pv-heading" + (Piece ? "" : " empty")}>
            <small>{Piece ? Piece.Category.toUpperCase() : "NOTHING SELECTED"}</small>
            <strong>{Piece ? Piece.Name : Level.Name}</strong>
          </div>
          <ToolDeck ref={Deck} Report={Report} />
          <Viewport Echo={Echo && Echo.Workspace === Workspace.Key ? Echo : null} Workspace={Workspace} Debug={Debug} Piece={Piece} Picked={Selected && !Selected.Folder ? Selected : null} Open={OpenPanel} />
        </section>
        {Docked && (
          <aside className="pv-dock pv-right">
            <div className="pv-tab">Inspector</div>
            <Inspector Workspace={Workspace} Dock={Dock} Chosen={Selected} Read={(Key, Start) => ReadRow(Selected.Id, Key, Start)} Write={(Key, Next) => WriteRow(Selected.Id, Key, Next)} Reset={() => ResetRow(Selected.Id)} />
          </aside>
        )}
      </div>
      {Panel && (
        <ToolOptions key={ToolScope} Spot={Panel} Workspace={Workspace} Active={ActiveTool} Read={ReadTool} Write={WriteTool} Reset={ResetTool} Last={Lasts[Workspace.Key]}
          Run={(GroupKey, ToolKey) => Deck.current?.Run(GroupKey, ToolKey)} Close={() => AssignPanel(null)} />
      )}
      <footer className="pv-controls">
        <span className="pv-label"><i />Prototype · Tool deck · awaiting approval</span>
        <div className="pv-widths" role="group" aria-label="Dock width">
          {Widths.map((Entry) => (
            <button key={Entry.Key} type="button" className={Width === Entry.Key ? "on" : ""} aria-pressed={Width === Entry.Key} onClick={() => AssignWidth(Entry.Key)} title={Entry.Note}>{Entry.Label}</button>
          ))}
        </div>
        <span className="pv-tip">Right-click the viewport for the tool's settings · switch workspace (`) to change the Outliner and Inspector · drag layers to reorder</span>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("Preview")).render(<Preview />);

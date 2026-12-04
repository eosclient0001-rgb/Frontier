//============================================================================================================================================
//                                                                PREVIEW.JSX
//============================================================================================================================================
// 🧩 Standalone preview of the editor around the tool deck. Left dock: the open workspace's own Outliner. Centre: the level switcher
// (Edit · Sim · Play beside it), the Construct row, the heading naming the selected piece, the deck, then the viewport; right-click
// in the viewport opens the current tool's panel. Right dock: the Inspector for the Outliner's selection. Both docks are Alloy's
// (AlloyDocks.css), each inside an .alloy-themed wrapper. Each workspace keeps its own selection, numbers, names, hidden and locked
// rows, copies, layer order and history; the strip at the bottom narrows the dock to show how the deck folds.

import React, { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Pencil, FlaskConical, Play, Box, ChevronDown, Columns2, ChartColumn, LayoutGrid, Command as Cue, PanelsLeftRight, Check, Plus, MousePointerClick } from "lucide-react";
import { ToolDeck } from "./ToolDeck.jsx";
import { Workspaces } from "./Decks.js";
import { DockOf, Levels, Collections, InCollection } from "./WorkspaceDocks.js";
import { Summary } from "./Levels.js";
import { Outliner } from "./Outliner.jsx";
import { Inspector } from "./Inspector.jsx";
import { ToolOptions } from "./ToolOptions.jsx";
import "./TyrePlugin.js";
import "./Preview.css";
import "./AlloyFonts.css";
import "./AlloyDocks.css";
import "./AlloyGlue.css";

const Widths = [
  { Key: "editor", Label: "Editor · side docks", Note: "Outliner 278 · Inspector 338, as in Alloy (drag the dividers)" },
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

const Began = Date.now();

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
  const [Locked, AssignLocked] = useState({});
  const [Orders, AssignOrders] = useState({});
  const [Copies, AssignCopies] = useState({});
  const [Removed, AssignRemoved] = useState({});
  const [Journals, AssignJournals] = useState({});
  const [LeftWidth, AssignLeftWidth] = useState(278);
  const [RightWidth, AssignRightWidth] = useState(338);
  const [LoadedLayers, AssignLoadedLayers] = useState({});
  const [Switching, AssignSwitching] = useState(false);
  const [Panel, AssignPanel] = useState(null);
  const Workspace = Workspaces.find((Each) => Each.Key === Current) || Workspaces[0];
  const Level = Levels.find((Each) => Each.Key === LevelKey);
  const PieceId = ScenePicks[LevelKey];
  const Found = PieceId?.startsWith("piece:") ? Level.Pieces.find((Each) => "piece:" + Each.Name === PieceId) : null;
  const Piece = Found && { ...Found, Name: Numbers[`Scene|${LevelKey}/${PieceId}|name`] ?? Found.Name };
  // Outliner layers: collections this workspace can load (Scene can load any). Membership comes from each piece's saved
  // "col:<Key>" override (assigned in the Scene inspector) falling back to the collection's category seed.
  const MembersOf = (Col) => Level.Pieces.filter((Each) => InCollection(Each, Col, Numbers[`Scene|${LevelKey}/piece:${Each.Name}|col:${Col.Key}`]));
  const LayersFor = Workspace.Key === "Scene" ? Collections : Collections.filter((Each) => Each.Workspace === Workspace.Key);
  const LayerStateKey = Workspace.Key + "/" + LevelKey;
  const LoadedCol = LayersFor.find((Each) => Each.Key === LoadedLayers[LayerStateKey]) || null;
  const CollectionCounts = Object.fromEntries(Collections.map((Col) => [Col.Key, MembersOf(Col).length]));
  const CollectionMembers = Object.fromEntries(Collections.map((Col) => [Col.Key, MembersOf(Col).map((Each) => "piece:" + Each.Name)]));
  const Ctx = {
    Level,
    Selection: Piece,
    CollectionCounts,
    CollectionMembers,
    Collection: LoadedCol && { ...LoadedCol, Members: MembersOf(LoadedCol) },
  };
  const Dock = DockOf(Workspace);
  const Scope = (RowId) => (Workspace.Key === "Scene" ? LevelKey + "/" : "") + RowId;
  const Stack = Workspace.Key + (Workspace.Key === "Scene" ? "/" + LevelKey : "");
  // Rows: the dock's own, copies placed under their source, removed ones dropped, then the saved order (layer stacks can be dragged);
  // a moved row takes the depth of the row it was dropped on.
  const Rows = useMemo(() =>
  {
    const Gone = Removed[Stack] || [];
    const Fresh = Dock.Rows(Ctx).flatMap((Each) => [Each, ...(Copies[Stack] || []).filter((Copy) => Copy.From === Each.Id).map((Copy) => ({ ...Each, Id: Copy.Id, Name: Copy.Name, Start: { ...Each.Start } }))])
      .filter((Each) => !Gone.includes(Each.Id));
    const Order = Orders[Stack];
    if (!Order) return Fresh;
    const Placed = Order.map((Saved) => { const Each = Fresh.find((Row) => Row.Id === Saved.Id); return Each && { ...Each, Depth: Saved.Depth }; }).filter(Boolean);
    return [...Placed, ...Fresh.filter((Row) => !Order.some((Saved) => Saved.Id === Row.Id))];
  }, [Dock, LevelKey, Orders, Copies, Removed, Stack, Piece?.Name, LoadedCol, Numbers]);
  const SelectedId = Workspace.Key === "Scene" ? PieceId ?? null : Picks[Workspace.Key] ?? Rows.find((Each) => !Each.Folder)?.Id;
  const Selected = Rows.find((Each) => Each.Id === SelectedId) || null;
  const Select = (RowId) =>
  {
    if (Workspace.Key === "Scene") AssignScenePicks((Previous) => ({ ...Previous, [LevelKey]: RowId }));
    else AssignPicks((Previous) => ({ ...Previous, [Workspace.Key]: RowId }));
  };
  const NumberKey = (RowId, Key) => `${Workspace.Key}|${Scope(RowId)}|${Key}`;
  const RowKey = (RowId) => `${Workspace.Key}|${Scope(RowId)}`;
  const ReadRow = (RowId, Key, Start) =>
  {
    const Saved = Numbers[NumberKey(RowId, Key)];
    if (Saved !== undefined) return Saved;
    const Each = Rows.find((Row) => Row.Id === RowId);
    return Each?.Start?.[Key] ?? Start;
  };
  const NameOf = (Each) => ReadRow(Each.Id, "name", Each.Name);
  // History (Alloy's document timeline): every change to a number, name, eye or lock is one entry per workspace; dragging a slider
  // keeps folding into the same entry. Undo, redo and restore write the remembered numbers back.
  const Books = { Numbers: AssignNumbers, Hidden: AssignHidden, Locked: AssignLocked };
  const Journal = Journals[Stack] || { Entries: [], Cursor: 0, Opened: Began };
  const Put = (Book, Key, Next) => Books[Book]((Previous) => { const Out = { ...Previous }; if (Next === undefined) delete Out[Key]; else Out[Key] = Next; return Out; });
  const Log = (Entry) => AssignJournals((Previous) =>
  {
    const Was = Previous[Stack] || Journal;
    const Kept = Was.Entries.slice(0, Was.Cursor);
    const Last = Kept[Kept.length - 1];
    if (Last && Last.Book === Entry.Book && Last.Key === Entry.Key && Entry.Time - Last.Time < 1500 && Entry.Book === "Numbers")
      Kept[Kept.length - 1] = { ...Last, After: Entry.After, Text: Entry.Text, Time: Entry.Time };
    else Kept.push(Entry);
    const Trimmed = Kept.slice(-80);
    return { ...Previous, [Stack]: { ...Was, Entries: Trimmed, Cursor: Trimmed.length } };
  });
  const Change = (Book, Key, Next, Text, RowId) =>
  {
    const Before = { Numbers, Hidden, Locked }[Book][Key];
    Put(Book, Key, Next);
    const Each = Rows.find((Row) => Row.Id === RowId);
    Log({ Book, Key, Before, After: Next, Text, RowId, Row: Each ? NameOf(Each) : RowId, Time: Date.now() });
  };
  const Travel = (Target) =>
  {
    const { Entries, Cursor } = Journal;
    for (let At = Cursor; At > Target; At--) Put(Entries[At - 1].Book, Entries[At - 1].Key, Entries[At - 1].Before);
    for (let At = Cursor; At < Target; At++) Put(Entries[At].Book, Entries[At].Key, Entries[At].After);
    AssignJournals((Previous) => ({ ...Previous, [Stack]: { ...Journal, Cursor: Target } }));
  };
  const WriteRow = (RowId, Key, Next, Text) => Change("Numbers", NumberKey(RowId, Key), Next, Text || `${Key} → ${Next}`, RowId);
  const ResetRow = (RowId) => AssignNumbers((Previous) => Object.fromEntries(Object.entries(Previous).filter(([Key]) => !Key.startsWith(RowKey(RowId) + "|") || Key.endsWith("|name"))));
  const HiddenHere = useMemo(() => Object.fromEntries(Rows.map((Each) => [Each.Id, !!Hidden[RowKey(Each.Id)]])), [Rows, Hidden, Workspace.Key, LevelKey]);
  const LockedHere = useMemo(() => Object.fromEntries(Rows.map((Each) => [Each.Id, !!Locked[RowKey(Each.Id)]])), [Rows, Locked, Workspace.Key, LevelKey]);
  const ToggleHidden = (RowId) => { const Each = Rows.find((Row) => Row.Id === RowId); Change("Hidden", RowKey(RowId), !HiddenHere[RowId], `${HiddenHere[RowId] ? "Showed" : "Hid"} ${Each ? NameOf(Each) : RowId}`, RowId); };
  const ToggleLocked = (RowId) => { const Each = Rows.find((Row) => Row.Id === RowId); Change("Locked", RowKey(RowId), !LockedHere[RowId], `${LockedHere[RowId] ? "Unlocked" : "Locked"} ${Each ? NameOf(Each) : RowId}`, RowId); };
  const Move = (Dragged, Target) =>
  {
    const List = Rows.map((Each) => ({ Id: Each.Id, Depth: Each.Depth }));
    const From = List.findIndex((Each) => Each.Id === Dragged);
    const [Taken] = List.splice(From, 1);
    const To = List.findIndex((Each) => Each.Id === Target);
    List.splice(To, 0, { ...Taken, Depth: List[To].Depth });
    AssignOrders((Previous) => ({ ...Previous, [Stack]: List }));
  };
  // One step up or down among the stack's layers (the command strip's arrows).
  const Shift = (RowId, Step) =>
  {
    const Leaves = Rows.filter((Each) => !Each.Folder);
    const At = Leaves.findIndex((Each) => Each.Id === RowId);
    const Next = Leaves[At + Step];
    if (!Next) return;
    const List = Rows.map((Each) => ({ Id: Each.Id, Depth: Each.Depth }));
    const From = List.findIndex((Each) => Each.Id === RowId);
    const To = List.findIndex((Each) => Each.Id === Next.Id);
    [List[From], List[To]] = [List[To], List[From]];
    AssignOrders((Previous) => ({ ...Previous, [Stack]: List }));
  };
  // A copy sits under its source and starts from the source's current numbers.
  const CopyRow = (RowId) =>
  {
    const Source = Rows.find((Each) => Each.Id === RowId);
    if (!Source || Source.Folder) return;
    const Root = Source.Id.split("~")[0];
    const Count = (Copies[Stack] || []).filter((Copy) => Copy.From === Root).length + 2;
    const Id = `${Root}~${Count}`;
    AssignCopies((Previous) => ({ ...Previous, [Stack]: [...(Previous[Stack] || []), { Id, From: Root, Name: `${NameOf(Source)} ${Count}` }] }));
    AssignNumbers((Previous) =>
    {
      const Out = { ...Previous };
      for (const [Key, Saved] of Object.entries(Previous)) if (Key.startsWith(RowKey(RowId) + "|") && !Key.endsWith("|name")) Out[RowKey(Id) + Key.slice(RowKey(RowId).length)] = Saved;
      return Out;
    });
    if (Orders[Stack]) AssignOrders((Previous) => { const List = [...Previous[Stack]]; const At = List.findIndex((Each) => Each.Id === RowId); List.splice(At + 1, 0, { Id, Depth: Source.Depth }); return { ...Previous, [Stack]: List }; });
    Select(Id);
  };
  const Remove = (RowId) =>
  {
    const Leaves = Rows.filter((Each) => !Each.Folder);
    const At = Leaves.findIndex((Each) => Each.Id === RowId);
    const Next = Leaves[At + 1] || Leaves[At - 1];
    AssignRemoved((Previous) => ({ ...Previous, [Stack]: [...(Previous[Stack] || []), RowId] }));
    if (RowId === SelectedId) Select(Next ? Next.Id : null);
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
          <div className="app alloy-themed alloy-material tp-alloy pv-alloy pv-left" style={{ width: LeftWidth }}>
            <Outliner key={Stack} Workspace={Workspace} Dock={Dock} Ctx={Ctx} Rows={Rows} Selected={SelectedId} Select={Select} ReadRow={ReadRow} NameOf={NameOf}
              Hidden={HiddenHere} ToggleHidden={ToggleHidden} Locked={LockedHere} ToggleLocked={ToggleLocked} Move={Move} Shift={Shift} Copy={CopyRow} Remove={Remove}
              Width={LeftWidth} AssignWidth={AssignLeftWidth}
              Layers={{
                List: LayersFor.map((Col) => ({ ...Col, Count: CollectionCounts[Col.Key] })),
                Loaded: LoadedCol && { ...LoadedCol, Count: CollectionCounts[LoadedCol.Key] },
                Load: (Key) => AssignLoadedLayers((Previous) => ({ ...Previous, [LayerStateKey]: Key })),
              }} />
          </div>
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
          <Viewport Echo={Echo && Echo.Workspace === Workspace.Key ? Echo : null} Workspace={Workspace} Debug={Debug} Piece={Piece} Picked={Selected && !Selected.Folder ? { ...Selected, Name: NameOf(Selected) } : null} Open={OpenPanel} />
        </section>
        {Docked && (
          <div className="app alloy-themed alloy-material tp-alloy pv-alloy pv-right" style={{ width: RightWidth }}>
            <Inspector Workspace={Workspace} Dock={Dock} Ctx={Ctx} Chosen={Selected} Rows={Rows} NameOf={NameOf}
              Read={(Key, Start) => ReadRow(Selected.Id, Key, Start)} Write={(Key, Next, Text) => WriteRow(Selected.Id, Key, Next, Text)} Reset={() => ResetRow(Selected.Id)}
              Hidden={HiddenHere} ToggleHidden={ToggleHidden} Locked={LockedHere} ToggleLocked={ToggleLocked}
              Journal={Journal} Undo={() => Travel(Journal.Cursor - 1)} Redo={() => Travel(Journal.Cursor + 1)} Restore={Travel}
              Select={Select} Width={RightWidth} AssignWidth={AssignRightWidth} />
          </div>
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

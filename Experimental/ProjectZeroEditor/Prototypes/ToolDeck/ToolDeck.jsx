//============================================================================================================================================
//                                                                TOOLDECK.JSX
//============================================================================================================================================
// 🧩 The workspace toolbar for the Project Zero editor viewport: one row, always 52 px high whatever the workspace. Monochrome with a
// single blue accent.
//   • Workspace button — first in the row. It names the open workspace and opens the picker: a search field, the pinned workspaces
//     (Scene, UV editor and Material by default, each on Ctrl+1…9), then every other workspace by shelf, built-in and plugin. Searching
//     also matches tool names, so "collider" finds Physics.
//   • Groups — every tool of the open workspace in captioned groups. When the dock is too narrow, groups fold into stacks (lowest
//     rank first): a stack shows the last tool used in it and opens the rest from its corner notch, a right-click or a press-and-hold.
//     Past that, trailing groups move into one overflow stack. The deck never wraps and never grows.
//   • Right side — a readout of the active tool (wide docks only) and the workspace's own debug view selector.
// Report (optional) hears every tool run, workspace switch and debug view change: { Topic: "Tool", Workspace, Group, Tool, Mode, Label },
// { Topic: "Workspace", Workspace, Debug, Active } or { Topic: "Debug", Workspace, Debug }. Active names the workspace's current tool
// ({ Group, Tool } keys). A ref exposes Run(GroupKey, ToolKey) and Active() so the viewport's right-click panel can drive the deck.
// Tools are exclusive (one cursor mode per workspace), toggles stay lit while on, commands flash once. Each workspace remembers its own
// tool, toggles, stack faces and debug view. Keys: the tool's shortcut, Ctrl+1…9 for pinned workspaces, Ctrl+[ and Ctrl+] to cycle
// them, ` (backquote) to open the picker.

import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pin, PinOff, Puzzle, Ellipsis, ChevronDown, Search } from "lucide-react";
import { Workspaces, Shelves } from "./Decks.js";
import "./ToolDeck.css";

const Sizes = { Button: 30, Gap: 2, Pad: 3, Between: 12 };
const GroupWidth = (Count) => Sizes.Pad * 2 + Count * Sizes.Button + (Count - 1) * Sizes.Gap;
const Defaults = ["Scene", "UV", "Material"];
const Saved = (Key, Fallback) => { try { const Read = JSON.parse(localStorage.getItem("ToolDeck." + Key)); return Read ?? Fallback; } catch { return Fallback; } };
const Keep = (Key, Payload) => { try { localStorage.setItem("ToolDeck." + Key, JSON.stringify(Payload)); } catch {} };
const Id = (Group, Tool) => Group.Key + "/" + Tool.Key;

// Which groups fold into stacks so the deck fits Room pixels: highest Rank first, later groups first among equals. If every group is
// folded and the deck is still too wide, only the first Shown groups stay and the rest go into the overflow stack.
export function PlanFolds(Groups, Room)
{
  const Folded = new Set();
  const Width = (Count) => Groups.slice(0, Count).reduce((Sum, Group, At) => Sum + GroupWidth(Folded.has(Group.Key) ? 1 : Group.Tools.length) + (At ? Sizes.Between : 0), 0);
  const Order = Groups.map((Group, At) => ({ Group, At })).filter(({ Group }) => Group.Tools.length > 1).sort((A, B) => B.Group.Rank - A.Group.Rank || B.At - A.At);
  for (const { Group } of Order)
  {
    if (Width(Groups.length) <= Room) break;
    Folded.add(Group.Key);
  }
  // Then give leftover room back: reopen the most important folded groups that still fit.
  for (const { Group } of [...Order].reverse())
  {
    if (!Folded.has(Group.Key)) continue;
    Folded.delete(Group.Key);
    if (Width(Groups.length) > Room) Folded.add(Group.Key);
  }
  let Shown = Groups.length;
  while (Shown > 1 && Width(Groups.length) > Room && Width(Shown) + Sizes.Between + GroupWidth(1) > Room) Shown--;
  if (Shown < Groups.length && Width(Groups.length) <= Room) Shown = Groups.length;
  return { Folded, Shown };
}

function Remembered(Workspace)
{
  const Tools = Workspace.Groups.flatMap((Group) => Group.Tools.map((Tool) => ({ Group, Tool })));
  const First = Tools.find(({ Tool }) => Tool.Mode === "Tool");
  return {
    Active: First ? Id(First.Group, First.Tool) : null,
    Toggled: Object.fromEntries(Tools.filter(({ Tool }) => Tool.Mode === "Toggle").map(({ Group, Tool }) => [Id(Group, Tool), !!Tool.On])),
    Faces: {},
  };
}

const Keycap = ({ Text }) => (Text ? <kbd className="td-key">{Text}</kbd> : null);

// ---------------------------------------------------------------------------------------------------- deck buttons

function ToolButton({ Group, Tool, Memory, Run, Hint, Order, Stack = null })
{
  const Full = Id(Group, Tool);
  const Lit = Tool.Mode === "Tool" ? Memory.Active === Full : Tool.Mode === "Toggle" ? !!Memory.Toggled[Full] : false;
  const [Flash, AssignFlash] = useState(0);
  const Hold = useRef(null);
  const Symbol = Tool.Symbol;
  const Press = () =>
  {
    if (Tool.Mode === "Command") AssignFlash((Count) => Count + 1);
    Run(Group, Tool);
  };
  return (
    <button
      type="button"
      className={"td-tool td-" + Tool.Mode.toLowerCase() + (Lit ? " lit" : "") + (Stack ? " stacked" : "") + (Stack && Stack.Holds ? " holds" : "")}
      style={{ "--order": Order }}
      aria-label={Tool.Label + (Tool.Shortcut ? ` (${Tool.Shortcut})` : "")}
      aria-pressed={Tool.Mode === "Command" ? undefined : Lit}
      data-tool={Full}
      onClick={Press}
      onContextMenu={Stack ? (Event) => { Event.preventDefault(); Stack.Open(Event.currentTarget); } : undefined}
      onPointerDown={Stack ? (Event) => { const Target = Event.currentTarget; Hold.current = setTimeout(() => { Hold.current = "opened"; Stack.Open(Target); }, 320); } : undefined}
      onPointerUp={Stack ? (Event) => { if (Hold.current === "opened") Event.preventDefault(); clearTimeout(Hold.current); } : undefined}
      onClickCapture={Stack ? (Event) => { if (Hold.current === "opened") { Hold.current = null; Event.stopPropagation(); } } : undefined}
      onPointerEnter={(Event) => Hint(Tool, Event.currentTarget, Stack ? Stack.Count : 0)}
      onPointerLeave={() => { Hint(null); if (Stack && Hold.current !== "opened") clearTimeout(Hold.current); }}
    >
      <Symbol size={16} strokeWidth={1.7} />
      {Tool.Mode === "Toggle" && <i className="td-dot" />}
      {Flash > 0 && <i key={Flash} className="td-ring" />}
      {Stack && <span className="td-notch" role="button" aria-label={"More " + Group.Label + " tools"} onClick={(Event) => { Event.stopPropagation(); Stack.Open(Event.currentTarget.parentElement); }} />}
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------- overlays

function useDismiss(Open, Close, Inside, Ignore = "")
{
  useEffect(() =>
  {
    if (!Open) return;
    const Press = (Event) => { if (!Inside.current?.contains(Event.target) && !(Ignore && Event.target.closest?.(Ignore))) Close(); };
    const Key = (Event) => { if (Event.key === "Escape") Close(); };
    const Timer = setTimeout(() => { addEventListener("pointerdown", Press, true); addEventListener("keydown", Key); });
    return () => { clearTimeout(Timer); removeEventListener("pointerdown", Press, true); removeEventListener("keydown", Key); };
  }, [Open]);
}

function Flyout({ Spot, Groups, Memory, Run, Close })
{
  const Inside = useRef(null);
  useDismiss(true, Close, Inside, ".td-notch, .td-more");
  const Width = 250;
  const Left = Math.max(8, Math.min(innerWidth - Width - 8, Spot.Left));
  return createPortal(
    <div className="td-flyout" ref={Inside} style={{ left: Left, top: Spot.Top, width: Width }} role="listbox">
      {Groups.map((Group) => (
        <div key={Group.Key} className="td-flyout-group">
          <header><span>{Group.Label}</span><small>{Group.Tools.length}</small></header>
          {Group.Tools.map((Tool) =>
          {
            const Full = Id(Group, Tool);
            const Lit = Tool.Mode === "Tool" ? Memory.Active === Full : Tool.Mode === "Toggle" ? !!Memory.Toggled[Full] : false;
            const Symbol = Tool.Symbol;
            return (
              <button key={Full} type="button" role="option" aria-selected={Lit} className={"td-flyout-row" + (Lit ? " lit" : "")} onClick={() => { Run(Group, Tool); if (Tool.Mode !== "Toggle") Close(); }}>
                <Symbol size={15} strokeWidth={1.7} />
                <span>{Tool.Label}<small>{Tool.Hint}</small></span>
                {Tool.Mode === "Toggle" ? <i className={"td-switch" + (Lit ? " on" : "")} /> : <Keycap Text={Tool.Shortcut} />}
              </button>
            );
          })}
        </div>
      ))}
    </div>,
    document.body,
  );
}

function HintTip({ Hint })
{
  const Rect = Hint.Rect;
  const Width = 230;
  const Left = Math.max(8, Math.min(innerWidth - Width - 8, Rect.left + Rect.width / 2 - Width / 2));
  return createPortal(
    <div className="td-hint" style={{ left: Left, top: Rect.bottom + 9, width: Width }} role="tooltip">
      <strong>{Hint.Tool.Label}<Keycap Text={Hint.Tool.Shortcut} /></strong>
      <span>{Hint.Tool.Hint}</span>
      {Hint.Count > 1 && <em>Hold, right-click or the notch · {Hint.Count - 1} more</em>}
      {Hint.Tool.Mode !== "Tool" && <em className="td-mode">{Hint.Tool.Mode === "Toggle" ? "Switch" : "Runs once"}</em>}
    </div>,
    document.body,
  );
}

// The workspace picker: search, pinned workspaces, then every other workspace by shelf. Arrow keys move, Enter opens.
function WorkspacePicker({ Spot, Current, Pinned, Open, TogglePin, Close })
{
  const Inside = useRef(null);
  const [Query, AssignQuery] = useState("");
  const [At, AssignAt] = useState(0);
  useDismiss(true, Close, Inside, ".td-workspace");
  const Needle = Query.trim().toLowerCase();
  const Row = (Workspace, Match = null) => ({ Workspace, Match });
  const Found = (Workspace) =>
  {
    if ((Workspace.Label + " " + Workspace.Note + " " + Workspace.Shelf).toLowerCase().includes(Needle)) return Row(Workspace);
    for (const Group of Workspace.Groups) for (const Tool of Group.Tools) if (Tool.Label.toLowerCase().includes(Needle)) return Row(Workspace, Tool.Label);
    return null;
  };
  const Sections = Needle
    ? [{ Key: "Found", Label: "Results", Rows: Workspaces.map(Found).filter(Boolean) }]
    : [
      { Key: "Pinned", Label: "Pinned", Rows: Pinned.map((Key) => Workspaces.find((Each) => Each.Key === Key)).filter(Boolean).map((Each) => Row(Each)) },
      ...Shelves.map((Shelf) => ({ Key: Shelf.Key, Label: Shelf.Label, Rows: Workspaces.filter((Each) => Each.Shelf === Shelf.Key && !Pinned.includes(Each.Key)).map((Each) => Row(Each)) })),
    ].filter((Section) => Section.Rows.length);
  const Flat = Sections.flatMap((Section) => Section.Rows);
  const Pick = (Key) => { Open(Key); Close(); };
  useEffect(() => { AssignAt(0); }, [Needle]);
  // Braces matter: newer browsers return a Promise from scrollIntoView, and React would call it as the cleanup.
  useEffect(() => { Inside.current?.querySelector(".td-pick.at")?.scrollIntoView({ block: "nearest" }); }, [At]);
  const Steer = (Event) =>
  {
    if (Event.key === "ArrowDown" || Event.key === "ArrowUp")
    {
      Event.preventDefault();
      if (Flat.length) AssignAt((Previous) => (Previous + (Event.key === "ArrowDown" ? 1 : Flat.length - 1)) % Flat.length);
    }
    if (Event.key === "Enter" && Flat[At]) Pick(Flat[At].Workspace.Key);
  };
  const Width = Math.min(330, innerWidth - 16);
  const Left = Math.max(8, Math.min(innerWidth - Width - 8, Spot.Left));
  let Index = 0;
  return createPortal(
    <div className="td-picker" ref={Inside} style={{ left: Left, top: Spot.Top, width: Width }} role="dialog" aria-label="Workspaces">
      <label className="td-find">
        <Search size={13} />
        <input autoFocus value={Query} placeholder="Find a workspace or tool" aria-label="Find a workspace or tool" onChange={(Event) => AssignQuery(Event.target.value)} onKeyDown={Steer} />
        <small>{Workspaces.length}</small>
      </label>
      <div className="td-pick-list" role="listbox">
        {Sections.map((Section) => (
          <section key={Section.Key}>
            <h4>{Section.Label}</h4>
            {Section.Rows.map(({ Workspace, Match }) =>
            {
              const Mine = Index++;
              const Symbol = Workspace.Symbol;
              const Kept = Pinned.indexOf(Workspace.Key);
              return (
                <div key={Workspace.Key} className={"td-pick" + (Workspace.Key === Current ? " current" : "") + (Mine === At ? " at" : "")} onPointerMove={() => Mine !== At && AssignAt(Mine)}>
                  <button type="button" role="option" aria-selected={Workspace.Key === Current} className="td-pick-open" onClick={() => Pick(Workspace.Key)}>
                    <Symbol size={15} strokeWidth={1.6} />
                    <span>
                      <strong>{Workspace.Label}{Workspace.Plugin && <Puzzle size={10} className="td-plugin" aria-label="Plugin" />}</strong>
                      <small>{Match ? "Has " + Match : Workspace.Note}</small>
                    </span>
                    {Kept >= 0 && Kept < 9 && <Keycap Text={"Ctrl " + (Kept + 1)} />}
                  </button>
                  <button type="button" className={"td-pin" + (Kept >= 0 ? " kept" : "")} aria-label={(Kept >= 0 ? "Unpin " : "Pin ") + Workspace.Label} aria-pressed={Kept >= 0}
                    disabled={Kept >= 0 && Pinned.length === 1} title={Kept >= 0 ? "Unpin" : "Pin for Ctrl+number"} onClick={() => TogglePin(Workspace.Key)}>
                    {Kept >= 0 ? <Pin size={12} /> : <PinOff size={12} />}
                  </button>
                </div>
              );
            })}
          </section>
        ))}
        {!Flat.length && <p className="td-none">No workspace or tool called “{Query}”</p>}
        {!Needle && <p className="td-plugin-note"><Puzzle size={11} />Plugins add workspaces with Register(&#123; Key, Label, Symbol, Groups &#125;)</p>}
      </div>
      <footer><Keycap Text="↑ ↓" /> move <Keycap Text="Enter" /> open <Keycap Text="Ctrl [ ]" /> cycle pinned <Keycap Text="Esc" /> close</footer>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------------------------------- deck

export const ToolDeck = forwardRef(function ToolDeck({ Report = null }, Outside)
{
  const [Pinned, AssignPinned] = useState(() => Saved("Pinned", Defaults).filter((Key) => Workspaces.some((Workspace) => Workspace.Key === Key)));
  const [Current, AssignCurrent] = useState(() => Saved("Current", "Scene"));
  const [Memories, AssignMemories] = useState(() => Saved("Memories", {}));
  const [Debugs, AssignDebugs] = useState(() => Saved("Debugs", {}));
  const [Room, AssignRoom] = useState(800);
  const [Open, AssignOpen] = useState(null);
  const [Picker, AssignPicker] = useState(null);
  const [Hint, AssignHint] = useState(null);
  const HintTimer = useRef(null);
  const GroupsBox = useRef(null);
  const SwitchButton = useRef(null);
  const Workspace = Workspaces.find((Each) => Each.Key === Current) || Workspaces[0];
  const Memory = { ...Remembered(Workspace), ...(Memories[Workspace.Key] || {}) };
  const DebugOf = (Each) => Debugs[Each.Key] || Each.Debug[0];
  const ActiveOf = (Each) =>
  {
    const Full = { ...Remembered(Each), ...(Memories[Each.Key] || {}) }.Active;
    if (!Full) return null;
    const [Group, Tool] = Full.split("/");
    return { Group, Tool };
  };
  useEffect(() => { Keep("Pinned", Pinned); }, [Pinned]);
  useEffect(() => { Keep("Current", Current); }, [Current]);
  useEffect(() => { Keep("Memories", Memories); }, [Memories]);
  useEffect(() => { Keep("Debugs", Debugs); }, [Debugs]);
  useEffect(() => { Report?.({ Topic: "Workspace", Workspace: Workspace.Key, Debug: DebugOf(Workspace), Active: ActiveOf(Workspace) }); }, []);
  // Room for the groups (the deck remounts per workspace, so the watch follows it).
  useLayoutEffect(() =>
  {
    const Box = GroupsBox.current;
    if (!Box) return;
    const Measure = () => AssignRoom(Box.clientWidth);
    Measure();
    const Watch = new ResizeObserver(Measure);
    Watch.observe(Box);
    return () => Watch.disconnect();
  }, [Current]);
  const Cycle = Pinned.includes(Current) ? Pinned : [...Pinned, Current];
  const Remember = (Change) => AssignMemories((Previous) => ({ ...Previous, [Workspace.Key]: Change({ ...Remembered(Workspace), ...(Previous[Workspace.Key] || {}) }) }));
  const Run = (Group, Tool) =>
  {
    const Full = Id(Group, Tool);
    Remember((Mine) =>
    {
      const Next = { ...Mine, Faces: { ...Mine.Faces, [Group.Key]: Tool.Key } };
      if (Tool.Mode === "Tool") Next.Active = Full;
      if (Tool.Mode === "Toggle") Next.Toggled = { ...Mine.Toggled, [Full]: !Mine.Toggled[Full] };
      return Next;
    });
    Report?.({ Topic: "Tool", Workspace: Workspace.Key, Group: Group.Key, Tool: Tool.Key, Mode: Tool.Mode, Label: Tool.Label });
  };
  useImperativeHandle(Outside, () => ({
    Run: (GroupKey, ToolKey) =>
    {
      const Group = Workspace.Groups.find((Each) => Each.Key === GroupKey);
      const Tool = Group?.Tools.find((Each) => Each.Key === ToolKey);
      if (Tool) Run(Group, Tool);
    },
    Active: () => ActiveOf(Workspace),
  }));
  const OpenWorkspace = (Key) =>
  {
    AssignOpen(null);
    AssignHint(null);
    AssignCurrent(Key);
    const Next = Workspaces.find((Each) => Each.Key === Key);
    Report?.({ Topic: "Workspace", Workspace: Key, Debug: Next ? DebugOf(Next) : null, Active: Next ? ActiveOf(Next) : null });
  };
  const AssignDebug = (Debug) =>
  {
    AssignDebugs((Previous) => ({ ...Previous, [Workspace.Key]: Debug }));
    Report?.({ Topic: "Debug", Workspace: Workspace.Key, Debug });
  };
  const TogglePin = (Key) => AssignPinned((Previous) =>
  {
    if (Previous.includes(Key)) return Previous.length > 1 ? Previous.filter((Each) => Each !== Key) : Previous;
    return [...Previous, Key];
  });
  const OpenPicker = () =>
  {
    if (Picker) { AssignPicker(null); return; }
    const Rect = SwitchButton.current.getBoundingClientRect();
    AssignOpen(null);
    AssignHint(null);
    clearTimeout(HintTimer.current);
    AssignPicker({ Left: Rect.left, Top: Rect.bottom + 8 });
  };
  const Hinted = (Tool, Target, Count = 0) =>
  {
    clearTimeout(HintTimer.current);
    if (!Tool) { AssignHint(null); return; }
    HintTimer.current = setTimeout(() => AssignHint({ Tool, Rect: Target.getBoundingClientRect(), Count }), 420);
  };
  // Keys.
  useEffect(() =>
  {
    const Press = (Event) =>
    {
      if (Event.target.closest?.("input, select, textarea, [contenteditable]")) return;
      if (Event.ctrlKey || Event.metaKey)
      {
        const Number_ = +Event.key;
        if (Number_ >= 1 && Number_ <= 9 && Pinned[Number_ - 1]) { Event.preventDefault(); OpenWorkspace(Pinned[Number_ - 1]); return; }
        if (Event.key === "[" || Event.key === "]")
        {
          Event.preventDefault();
          const At = Cycle.indexOf(Current);
          OpenWorkspace(Cycle[(At + (Event.key === "]" ? 1 : Cycle.length - 1)) % Cycle.length]);
          return;
        }
      }
      if (!Event.ctrlKey && !Event.metaKey && !Event.altKey && Event.key === "`")
      {
        Event.preventDefault();
        OpenPicker();
        return;
      }
      const Pressed = (Event.ctrlKey || Event.metaKey ? "Ctrl+" : "") + (Event.key === " " ? "Space" : Event.key === "Delete" ? "Del" : Event.key.length === 1 ? Event.key.toUpperCase() : Event.key);
      for (const Group of Workspace.Groups) for (const Tool of Group.Tools)
      {
        if (Tool.Shortcut && Tool.Shortcut.toUpperCase() === Pressed.toUpperCase())
        {
          Event.preventDefault();
          Run(Group, Tool);
          return;
        }
      }
    };
    addEventListener("keydown", Press);
    return () => removeEventListener("keydown", Press);
  });
  const Plan = useMemo(() => PlanFolds(Workspace.Groups, Room), [Workspace, Room]);
  const Active = (() =>
  {
    for (const Group of Workspace.Groups) for (const Tool of Group.Tools) if (Id(Group, Tool) === Memory.Active) return { Group, Tool };
    return null;
  })();
  const OpenStack = (Groups, Target) =>
  {
    const Rect = Target.getBoundingClientRect();
    AssignHint(null);
    clearTimeout(HintTimer.current);
    AssignOpen({ Groups, Spot: { Left: Rect.left - 4, Top: Rect.bottom + 8 } });
  };
  let Order = 0;
  const Symbol = Workspace.Symbol;
  const Kept = Workspace.Groups.slice(Plan.Shown);
  const Slot = Pinned.indexOf(Workspace.Key);
  return (
    <div className="td" data-workspace={Workspace.Key}>
      <div className="td-deck" key={Workspace.Key}>
        <div className="td-group td-workspace-group">
          <button type="button" ref={SwitchButton} className={"td-workspace" + (Picker ? " open" : "")} aria-haspopup="dialog" aria-expanded={!!Picker}
            aria-label={Workspace.Label + " workspace · switch workspace (`)"} title={`${Workspace.Label} · ${Workspace.Note}${Slot >= 0 && Slot < 9 ? ` · Ctrl+${Slot + 1}` : ""} · \` to switch`} onClick={OpenPicker}>
            <Symbol size={16} strokeWidth={1.7} />
            <span>{Workspace.Label}</span>
            {Workspace.Plugin && <Puzzle size={10} className="td-plugin" aria-label="Plugin" />}
            <ChevronDown size={12} className="td-workspace-chevron" />
          </button>
          <span className="td-caption">Workspace</span>
        </div>
        <i className="td-divider" />
        <div className="td-groups" ref={GroupsBox}>
          {Workspace.Groups.slice(0, Plan.Shown).map((Group) =>
          {
            const Holds = Active && Active.Group === Group;
            const Caption = <span className={"td-caption" + (Holds ? " holds" : "")}>{Group.Label}</span>;
            if (Plan.Folded.has(Group.Key))
            {
              const FaceKey = Holds ? Active.Tool.Key : Memory.Faces[Group.Key];
              const Face = Group.Tools.find((Tool) => Tool.Key === FaceKey) || Group.Tools[0];
              return (
                <div key={Group.Key} className="td-group folded" data-group={Group.Key}>
                  <div className="td-capsule">
                    <ToolButton Group={Group} Tool={Face} Memory={Memory} Run={Run} Hint={Hinted} Order={Order++}
                      Stack={{ Count: Group.Tools.length, Holds, Open: (Target) => OpenStack([Group], Target) }} />
                  </div>
                  {Caption}
                </div>
              );
            }
            return (
              <div key={Group.Key} className="td-group" data-group={Group.Key}>
                <div className="td-capsule">
                  {Group.Tools.map((Tool) => <ToolButton key={Tool.Key} Group={Group} Tool={Tool} Memory={Memory} Run={Run} Hint={Hinted} Order={Order++} />)}
                </div>
                {Caption}
              </div>
            );
          })}
          {Kept.length > 0 && (
            <div className="td-group folded" data-group="more">
              <div className="td-capsule">
                <button type="button" className={"td-tool td-more" + (Active && Kept.includes(Active.Group) ? " holds" : "")} style={{ "--order": Order++ }} aria-label={`${Kept.length} more groups`}
                  onClick={(Event) => (Open ? AssignOpen(null) : OpenStack(Kept, Event.currentTarget))}>
                  <Ellipsis size={16} />
                </button>
              </div>
              <span className="td-caption">+{Kept.length}</span>
            </div>
          )}
        </div>
        <div className="td-readout" aria-live="polite">
          {Active ? (
            <>
              <strong><i />{Active.Tool.Label}<Keycap Text={Active.Tool.Shortcut} /></strong>
              <small>{Active.Tool.Hint}</small>
            </>
          ) : <small>No tool</small>}
        </div>
        <label className="td-view">
          <span className="td-view-box">
            <select aria-label={Workspace.Label + " debug view"} value={DebugOf(Workspace)} onChange={(Event) => AssignDebug(Event.target.value)}>
              {Workspace.Debug.map((Entry) => <option key={Entry}>{Entry}</option>)}
            </select>
            <ChevronDown size={12} />
          </span>
          <span className="td-caption">Debug</span>
        </label>
      </div>
      {Open && <Flyout Spot={Open.Spot} Groups={Open.Groups} Memory={Memory} Run={Run} Close={() => AssignOpen(null)} />}
      {Picker && <WorkspacePicker Spot={Picker} Current={Current} Pinned={Pinned} Open={OpenWorkspace} TogglePin={TogglePin} Close={() => AssignPicker(null)} />}
      {Hint && !Open && <HintTip Hint={Hint} />}
    </div>
  );
});

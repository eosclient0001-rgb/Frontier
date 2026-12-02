//============================================================================================================================================
//                                                                TOOLDECK.JSX
//============================================================================================================================================
// 🧩 The workspace toolbar for the Project Zero editor viewport. Two rows, always the same height (38 + 52 px) whatever the workspace:
//   • Rail — the pinned workspaces (Scene, UV editor and Material by default) with a sliding accent marker; each workspace keeps its own
//     hue. "Workspaces" opens the library of every workspace, built-in and plugin, where they are pinned and unpinned.
//   • Deck — every tool of the open workspace in captioned groups. When the dock is too narrow, groups fold into stacks (lowest
//     rank first): a stack shows the last tool used in it and opens the rest from its corner notch, a right-click or a press-and-hold.
//     Past that, trailing groups move into one overflow stack. The deck never wraps and never grows.
//     On the right sit a readout of the active tool and the workspace's view selector.
// Report (optional) hears every tool run and workspace switch: { Workspace, Group, Tool, Kind, Label } or { Workspace, Kind: "Workspace" }.
// Tools are exclusive (one cursor mode per workspace), toggles stay lit while on, commands flash once. Each workspace remembers its own
// tool, toggles and stack faces. Keys: the tool's shortcut, Ctrl+1…9 for pinned workspaces, Ctrl+[ and Ctrl+] to cycle them.

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, LayoutGrid, Pin, PinOff, Puzzle, Ellipsis, ChevronDown } from "lucide-react";
import { Workspaces, Shelves } from "./Decks.js";
import "./ToolDeck.css";

const Sizes = { Button: 30, Gap: 2, Pad: 3, Between: 12 };
const GroupWidth = (Count) => Sizes.Pad * 2 + Count * Sizes.Button + (Count - 1) * Sizes.Gap;
const Defaults = ["Scene", "UV", "Material"];
const Saved = (Key, Fallback) => { try { const Read = JSON.parse(localStorage.getItem("ToolDeck." + Key)); return Read ?? Fallback; } catch { return Fallback; } };
const Keep = (Key, Data) => { try { localStorage.setItem("ToolDeck." + Key, JSON.stringify(Data)); } catch {} };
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
  const First = Tools.find(({ Tool }) => Tool.Kind === "Tool");
  return {
    Active: First ? Id(First.Group, First.Tool) : null,
    Toggled: Object.fromEntries(Tools.filter(({ Tool }) => Tool.Kind === "Toggle").map(({ Group, Tool }) => [Id(Group, Tool), !!Tool.On])),
    Faces: {},
  };
}

const Keycap = ({ Text }) => (Text ? <kbd className="td-key">{Text}</kbd> : null);

// ---------------------------------------------------------------------------------------------------- deck buttons

function ToolButton({ Group, Tool, Memory, Run, Hint, Order, Stack = null })
{
  const Full = Id(Group, Tool);
  const Lit = Tool.Kind === "Tool" ? Memory.Active === Full : Tool.Kind === "Toggle" ? !!Memory.Toggled[Full] : false;
  const [Flash, AssignFlash] = useState(0);
  const Hold = useRef(null);
  const Symbol = Tool.Symbol;
  const Press = () =>
  {
    if (Tool.Kind === "Command") AssignFlash((Count) => Count + 1);
    Run(Group, Tool);
  };
  return (
    <button
      type="button"
      className={"td-tool td-" + Tool.Kind.toLowerCase() + (Lit ? " lit" : "") + (Stack ? " stacked" : "") + (Stack && Stack.Holds ? " holds" : "")}
      style={{ "--order": Order }}
      aria-label={Tool.Label + (Tool.Shortcut ? ` (${Tool.Shortcut})` : "")}
      aria-pressed={Tool.Kind === "Command" ? undefined : Lit}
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
      {Tool.Kind === "Toggle" && <i className="td-dot" />}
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
    <div className="td-flyout" ref={Inside} style={{ left: Left, top: Spot.Top, width: Width, "--accent": Spot.Accent }} role="listbox">
      {Groups.map((Group) => (
        <div key={Group.Key} className="td-flyout-group">
          <header><span>{Group.Label}</span><small>{Group.Tools.length}</small></header>
          {Group.Tools.map((Tool) =>
          {
            const Full = Id(Group, Tool);
            const Lit = Tool.Kind === "Tool" ? Memory.Active === Full : Tool.Kind === "Toggle" ? !!Memory.Toggled[Full] : false;
            const Symbol = Tool.Symbol;
            return (
              <button key={Full} type="button" role="option" aria-selected={Lit} className={"td-flyout-row" + (Lit ? " lit" : "")} onClick={() => { Run(Group, Tool); if (Tool.Kind !== "Toggle") Close(); }}>
                <Symbol size={15} strokeWidth={1.7} />
                <span>{Tool.Label}<small>{Tool.Hint}</small></span>
                {Tool.Kind === "Toggle" ? <i className={"td-switch" + (Lit ? " on" : "")} /> : <Keycap Text={Tool.Shortcut} />}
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
      {Hint.Tool.Kind !== "Tool" && <em className="td-kind">{Hint.Tool.Kind === "Toggle" ? "Switch" : "Runs once"}</em>}
    </div>,
    document.body,
  );
}

function LibraryPanel({ Spot, Current, Pinned, Open, TogglePin, Close })
{
  const Inside = useRef(null);
  useDismiss(true, Close, Inside, ".td-library-button, .td-puck");
  const Width = Math.min(600, innerWidth - 16);
  const Left = Math.max(8, Math.min(innerWidth - Width - 8, Spot.Right - Width));
  return createPortal(
    <div className="td-library" ref={Inside} style={{ left: Left, top: Spot.Top, width: Width }} role="dialog" aria-label="Workspaces">
      <header>
        <strong>Workspaces</strong>
        <span>{Workspaces.length} available · {Pinned.length} pinned to the rail</span>
      </header>
      <div className="td-shelves">
        {Shelves.map((Shelf) =>
        {
          const Own = Workspaces.filter((Workspace) => Workspace.Shelf === Shelf.Key);
          return (
            <section key={Shelf.Key} className="td-shelf">
              <h4>{Shelf.Label}</h4>
              <div className="td-tiles">
                {Own.map((Workspace) =>
                {
                  const Symbol = Workspace.Symbol;
                  const Count = Workspace.Groups.reduce((Sum, Group) => Sum + Group.Tools.length, 0);
                  const Kept = Pinned.includes(Workspace.Key);
                  return (
                    <div key={Workspace.Key} className={"td-tile" + (Workspace.Key === Current ? " current" : "")} style={{ "--hue": Workspace.Hue }}>
                      <button type="button" className="td-tile-open" onClick={() => { Open(Workspace.Key); Close(); }}>
                        <span className="td-tile-symbol"><Symbol size={17} strokeWidth={1.6} /></span>
                        <span className="td-tile-text">
                          <strong>{Workspace.Label}{Workspace.Plugin && <Puzzle size={11} className="td-plugin" aria-label="Plugin" />}</strong>
                          <small>{Workspace.Note}</small>
                          <em>{Count} tools · {Workspace.Groups.length} groups</em>
                        </span>
                      </button>
                      <button type="button" className={"td-pin" + (Kept ? " kept" : "")} aria-label={(Kept ? "Unpin " : "Pin ") + Workspace.Label} aria-pressed={Kept} disabled={Kept && Pinned.length === 1} onClick={() => TogglePin(Workspace.Key)}>
                        {Kept ? <Pin size={13} /> : <PinOff size={13} />}
                      </button>
                    </div>
                  );
                })}
                {Shelf.Key === "Plugins" && (
                  <div className="td-tile td-tile-add" title="Plugins register their own workspace and deck (see TyrePlugin.js)">
                    <span className="td-tile-symbol"><Puzzle size={17} strokeWidth={1.6} /></span>
                    <span className="td-tile-text"><strong>Add a plugin workspace</strong><small>Register(&#123; Key, Label, Hue, Groups &#125;)</small></span>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <footer><Keycap Text="Ctrl 1–9" /> pinned workspaces <Keycap Text="Ctrl [ ]" /> cycle <Keycap Text="Esc" /> close</footer>
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------------------------------- deck

export function ToolDeck({ Report = null })
{
  const [Pinned, AssignPinned] = useState(() => Saved("Pinned", Defaults).filter((Key) => Workspaces.some((Workspace) => Workspace.Key === Key)));
  const [Current, AssignCurrent] = useState(() => Saved("Current", "Scene"));
  const [Memories, AssignMemories] = useState(() => Saved("Memories", {}));
  const [Views, AssignViews] = useState(() => Saved("Views", {}));
  const [Room, AssignRoom] = useState(800);
  const [Open, AssignOpen] = useState(null);
  const [Library, AssignLibrary] = useState(null);
  const [Hint, AssignHint] = useState(null);
  const [Marker, AssignMarker] = useState({ Left: 0, Width: 0 });
  const [Ends, AssignEnds] = useState({ Start: false, End: false });
  const HintTimer = useRef(null);
  const GroupsBox = useRef(null);
  const Track = useRef(null);
  const Tabs = useRef({});
  const Workspace = Workspaces.find((Each) => Each.Key === Current) || Workspaces[0];
  const Memory = { ...Remembered(Workspace), ...(Memories[Workspace.Key] || {}) };
  useEffect(() => Keep("Pinned", Pinned), [Pinned]);
  useEffect(() => Keep("Current", Current), [Current]);
  useEffect(() => Keep("Memories", Memories), [Memories]);
  useEffect(() => Keep("Views", Views), [Views]);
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
  // Rail marker and scroll ends.
  const Rail = Pinned.includes(Current) ? Pinned : [...Pinned, Current];
  const PlaceMarker = () =>
  {
    const Tab = Tabs.current[Current], Box = Track.current;
    if (Tab) AssignMarker({ Left: Tab.offsetLeft, Width: Tab.offsetWidth });
    if (Box) AssignEnds({ Start: Box.scrollLeft > 1, End: Box.scrollLeft + Box.clientWidth < Box.scrollWidth - 1 });
  };
  useLayoutEffect(() =>
  {
    PlaceMarker();
    Tabs.current[Current]?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [Current, Rail.join()]);
  useEffect(() =>
  {
    const Watch = new ResizeObserver(PlaceMarker);
    if (Track.current) Watch.observe(Track.current);
    return () => Watch.disconnect();
  }, [Current]);
  const Remember = (Change) => AssignMemories((Previous) => ({ ...Previous, [Workspace.Key]: Change({ ...Remembered(Workspace), ...(Previous[Workspace.Key] || {}) }) }));
  const Run = (Group, Tool) =>
  {
    const Full = Id(Group, Tool);
    Remember((Mine) =>
    {
      const Next = { ...Mine, Faces: { ...Mine.Faces, [Group.Key]: Tool.Key } };
      if (Tool.Kind === "Tool") Next.Active = Full;
      if (Tool.Kind === "Toggle") Next.Toggled = { ...Mine.Toggled, [Full]: !Mine.Toggled[Full] };
      return Next;
    });
    Report?.({ Workspace: Workspace.Key, Group: Group.Key, Tool: Tool.Key, Kind: Tool.Kind, Label: Tool.Label });
  };
  const OpenWorkspace = (Key) =>
  {
    AssignOpen(null);
    AssignHint(null);
    AssignCurrent(Key);
    if (!Pinned.includes(Key)) AssignPinned((Previous) => [...Previous, Key]);
    Report?.({ Workspace: Key, Kind: "Workspace" });
  };
  const TogglePin = (Key) => AssignPinned((Previous) =>
  {
    if (Previous.includes(Key)) return Previous.length > 1 ? Previous.filter((Each) => Each !== Key) : Previous;
    return [...Previous, Key];
  });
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
        if (Number_ >= 1 && Number_ <= 9 && Rail[Number_ - 1]) { Event.preventDefault(); OpenWorkspace(Rail[Number_ - 1]); return; }
        if (Event.key === "[" || Event.key === "]")
        {
          Event.preventDefault();
          const At = Rail.indexOf(Current);
          OpenWorkspace(Rail[(At + (Event.key === "]" ? 1 : Rail.length - 1)) % Rail.length]);
          return;
        }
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
    AssignOpen({ Groups, Spot: { Left: Rect.left - 4, Top: Rect.bottom + 8, Accent: Workspace.Hue } });
  };
  const View = Views[Workspace.Key] || Workspace.Views[0];
  let Order = 0;
  const Symbol = Workspace.Symbol;
  const Kept = Workspace.Groups.slice(Plan.Shown);
  return (
    <div className="td" style={{ "--accent": Workspace.Hue }} data-workspace={Workspace.Key}>
      <nav className="td-rail" aria-label="Workspaces">
        <button type="button" className="td-scroll" aria-label="Scroll workspaces left" disabled={!Ends.Start} onClick={() => Track.current.scrollBy({ left: -200, behavior: "smooth" })}><ChevronLeft size={14} /></button>
        <div className="td-track" ref={Track} onScroll={PlaceMarker} role="tablist">
          <i className="td-marker" style={{ transform: `translateX(${Marker.Left}px)`, width: Marker.Width }} />
          {Rail.map((Key, At) =>
          {
            const Each = Workspaces.find((Entry) => Entry.Key === Key);
            if (!Each) return null;
            const Mark = Each.Symbol;
            return (
              <button key={Key} ref={(Node) => (Tabs.current[Key] = Node)} type="button" role="tab" aria-selected={Key === Current}
                className={"td-tab" + (Key === Current ? " current" : "") + (Pinned.includes(Key) ? "" : " loose")} style={{ "--hue": Each.Hue }}
                title={`${Each.Label}${At < 9 ? ` · Ctrl+${At + 1}` : ""}`} onClick={() => OpenWorkspace(Key)}>
                <Mark size={14} strokeWidth={1.7} />
                <span>{Each.Label}</span>
                {Each.Plugin && <Puzzle size={10} className="td-plugin" aria-label="Plugin" />}
              </button>
            );
          })}
        </div>
        <button type="button" className="td-scroll" aria-label="Scroll workspaces right" disabled={!Ends.End} onClick={() => Track.current.scrollBy({ left: 200, behavior: "smooth" })}><ChevronRight size={14} /></button>
        <button type="button" className={"td-library-button" + (Library ? " open" : "")} aria-haspopup="dialog" aria-expanded={!!Library}
          onClick={(Event) => { const Rect = Event.currentTarget.getBoundingClientRect(); AssignLibrary(Library ? null : { Right: Rect.right, Top: Rect.bottom + 8 }); }}>
          <LayoutGrid size={13} /><span>Workspaces</span><small>{Workspaces.length}</small>
        </button>
      </nav>
      <div className="td-deck" key={Workspace.Key}>
        <button type="button" className="td-puck" aria-label={Workspace.Label + " workspace · open the library"} title={`${Workspace.Label} · ${Workspace.Note}`}
          onClick={(Event) => { const Rect = Event.currentTarget.getBoundingClientRect(); AssignLibrary(Library ? null : { Right: Rect.left + 600, Top: Rect.bottom + 8 }); }}>
          <Symbol size={18} strokeWidth={1.6} />
        </button>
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
            <select aria-label={Workspace.Label + " view"} value={View} onChange={(Event) => AssignViews((Previous) => ({ ...Previous, [Workspace.Key]: Event.target.value }))}>
              {Workspace.Views.map((Entry) => <option key={Entry}>{Entry}</option>)}
            </select>
            <ChevronDown size={12} />
          </span>
          <span className="td-caption">View</span>
        </label>
      </div>
      {Open && <Flyout Spot={Open.Spot} Groups={Open.Groups} Memory={Memory} Run={Run} Close={() => AssignOpen(null)} />}
      {Library && <LibraryPanel Spot={Library} Current={Current} Pinned={Pinned} Open={OpenWorkspace} TogglePin={TogglePin} Close={() => AssignLibrary(null)} />}
      {Hint && !Open && <HintTip Hint={Hint} />}
    </div>
  );
}

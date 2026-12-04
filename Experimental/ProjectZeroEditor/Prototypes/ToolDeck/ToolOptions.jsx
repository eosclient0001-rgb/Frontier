//============================================================================================================================================
//                                                              TOOLOPTIONS.JSX
//============================================================================================================================================
// 🧩 Right-click in the viewport: the current tool's own panel opens at the pointer as a SPLIT VIEW (Texture Studio's menus, but a
// two-column outliner + inspector instead of a grid). Left rail: the tool and its shortcut, then the tool's setting groups as rows
// (Stroke, Tip, Spacing… each with a one-line summary of its current numbers). Right: the picked group's full settings as an Alloy
// property block — stroke → stroke radius, strength, colour, angle. The other tools of the group sit below the rail as Alloy's round
// command buttons, and two lines close the panel: repeat the last one-shot command, and reset the tool's settings.
// Esc or a click outside closes it; ↑/↓ walk the group list.

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RotateCcw, Repeat, ChevronRight } from "lucide-react";
import { Fields, Shown } from "./Fields.jsx";
import { SettingsOf } from "./ToolSettings.js";

// A one-line summary of a group's current numbers for its rail row: the first two settings, short forms.
function Summary({ Group, Read })
{
  const Parts = [];
  for (const Field of Group.Fields)
  {
    if (Parts.length >= 2) break;
    if (Field.Type === "Slider") Parts.push(Shown(Field, Read(Field.Key, Field.Start)));
    else if (Field.Type === "Choice") Parts.push(String(Read(Field.Key, Field.Start)));
    else if (Field.Type === "Switch") Parts.push(Field.Label + " " + (Read(Field.Key, Field.Start) ? "on" : "off"));
    else if (Field.Type === "Colour") Parts.push(String(Read(Field.Key, Field.Start)).toUpperCase());
  }
  return <small>{Parts.join(" · ")}</small>;
}

export function ToolOptions({ Spot, Workspace, Active, Read, Write, Run, Reset, Last, Close })
{
  const Inside = useRef(null);
  const [Place, AssignPlace] = useState({ Left: Spot.X, Top: Spot.Y, Ready: false });
  const [Picked, AssignPicked] = useState(null);
  const Group = Workspace.Groups.find((Each) => Each.Key === Active?.Group);
  const Tool = Group?.Tools.find((Each) => Each.Key === Active?.Tool);
  const Groups = Tool ? SettingsOf(Workspace.Key, Group.Key, Tool.Key) : [];
  const Current = Groups.find((Each) => Each.Key === Picked) || Groups[0];
  useEffect(() =>
  {
    const Press = (Event) => { if (!Inside.current?.contains(Event.target)) Close(); };
    const Key = (Event) => { if (Event.key === "Escape") Close(); };
    const Timer = setTimeout(() => { addEventListener("pointerdown", Press, true); addEventListener("keydown", Key); });
    return () => { clearTimeout(Timer); removeEventListener("pointerdown", Press, true); removeEventListener("keydown", Key); };
  }, []);
  // Keep the panel on screen: open towards the bottom right of the pointer, flip when it would spill over an edge.
  useLayoutEffect(() =>
  {
    const Box = Inside.current?.getBoundingClientRect();
    if (!Box) return;
    const Left = Spot.X + Box.width + 8 > innerWidth ? Math.max(8, Spot.X - Box.width) : Spot.X;
    const Top = Spot.Y + Box.height + 8 > innerHeight ? Math.max(8, innerHeight - Box.height - 8) : Spot.Y;
    AssignPlace({ Left, Top, Ready: true });
  }, [Active?.Tool]);
  if (!Tool)
    return createPortal(
      <div className="app alloy-themed alloy-material tp-alloy to ready" ref={Inside} style={{ left: Spot.X, top: Spot.Y }} role="dialog" aria-label="Tool settings">
        <p className="to-none">No tool is active in {Workspace.Label}. Pick one in the toolbar.</p>
      </div>,
      document.body,
    );
  const Symbol = Tool.Symbol;
  const Others = Group.Tools.filter((Each) => Each.Mode === "Tool");
  // ↑/↓ walk the group rail.
  const Steer = (Event) =>
  {
    if (Event.target.tagName === "INPUT" || Event.target.tagName === "SELECT") return;
    if (Event.key !== "ArrowDown" && Event.key !== "ArrowUp") return;
    Event.preventDefault();
    const At = Groups.indexOf(Current);
    AssignPicked(Groups[Math.max(0, Math.min(Groups.length - 1, At + (Event.key === "ArrowDown" ? 1 : -1)))]?.Key);
  };
  return createPortal(
    <div className={"app alloy-themed alloy-material tp-alloy to split" + (Place.Ready ? " ready" : "")} ref={Inside} style={{ left: Place.Left, top: Place.Top }} role="dialog" aria-label={Tool.Label + " settings"} onContextMenu={(Event) => Event.preventDefault()} onKeyDown={Steer}>
      <div className="tp-inspector-identity">
        <div className="tp-identity-icon"><span className="tp-type-icon tp-type-material" style={{ width: 42, height: 42, "--type-color": "#d79564" }}><Symbol size={21} strokeWidth={1.5} /></span></div>
        <div>
          <small>{Group.Label.toUpperCase()} · {Workspace.Label.toUpperCase()}{Tool.Shortcut ? " · " + Tool.Shortcut : ""}</small>
          <h1>{Tool.Label}</h1>
        </div>
      </div>
      <p className="to-hint">{Tool.Hint}</p>
      <div className="to-split">
        <div className="to-rail" role="listbox" aria-label={Tool.Label + " setting groups"}>
          {Groups.map((Entry) => (
            <button key={Entry.Key} type="button" role="option" aria-selected={Current === Entry} className={"to-group" + (Current === Entry ? " on" : "")} onClick={() => AssignPicked(Entry.Key)}>
              <span>
                <strong>{Entry.Label}</strong>
                <Summary Group={Entry} Read={Read} />
              </span>
              <ChevronRight size={12} />
            </button>
          ))}
          {Others.length > 1 && (
            <div className="to-others">
              <div className="tp-section-label"><span>{Group.Label.toUpperCase()}</span><small>{Others.length} tools</small></div>
              <div className="tp-layer-commands" role="toolbar" aria-label={Group.Label}>
                {Others.map((Each) =>
                {
                  const Mark = Each.Symbol;
                  return (
                    <button key={Each.Key} type="button" aria-pressed={Each.Key === Tool.Key} aria-label={Each.Label} title={Each.Label + (Each.Shortcut ? ` (${Each.Shortcut})` : "")} onClick={() => Run(Group.Key, Each.Key)}>
                      <Mark size={15} strokeWidth={1.7} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <div className="to-detail">
          {Current && (
            <section className="tp-property-block" key={Current.Key}>
              <h2><i className="warm" />{Current.Label} <small>{Current.Note || `${Current.Fields.length} setting${Current.Fields.length === 1 ? "" : "s"}`}</small></h2>
              <Fields List={Current.Fields} Read={Read} Write={Write} />
            </section>
          )}
        </div>
      </div>
      <div className="tp-history-commands">
        <button type="button" disabled={!Last} onClick={() => { Run(Last.Group, Last.Tool); Close(); }}>
          <Repeat size={13} /><span>{Last ? "Repeat " + Last.Label : "Repeat last command"}</span>{Last?.Shortcut && <kbd>{Last.Shortcut}</kbd>}
        </button>
        <button type="button" onClick={Reset}><RotateCcw size={13} /><span>Reset {Tool.Label.toLowerCase()} settings</span></button>
      </div>
    </div>,
    document.body,
  );
}

//============================================================================================================================================
//                                                              TOOLOPTIONS.JSX
//============================================================================================================================================
// 🧩 Right-click in the viewport: the current tool's own panel opens at the pointer, drawn as one Alloy property block (the docks'
// look). It shows the tool (icon tile, group, name, shortcut), its settings (ToolSettings.js, the same Alloy fields as the Inspector),
// the other tools of its group as Alloy's round command buttons, and two lines at the bottom: repeat the last one-shot command, and
// reset the tool's settings. Esc or a click outside closes it.

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RotateCcw, Repeat } from "lucide-react";
import { Fields } from "./Fields.jsx";
import { SettingsOf } from "./ToolSettings.js";

export function ToolOptions({ Spot, Workspace, Active, Read, Write, Run, Reset, Last, Close })
{
  const Inside = useRef(null);
  const [Place, AssignPlace] = useState({ Left: Spot.X, Top: Spot.Y, Ready: false });
  const Group = Workspace.Groups.find((Each) => Each.Key === Active?.Group);
  const Tool = Group?.Tools.find((Each) => Each.Key === Active?.Tool);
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
  return createPortal(
    <div className={"app alloy-themed alloy-material tp-alloy to" + (Place.Ready ? " ready" : "")} ref={Inside} style={{ left: Place.Left, top: Place.Top }} role="dialog" aria-label={Tool.Label + " settings"} onContextMenu={(Event) => Event.preventDefault()}>
      <div className="tp-inspector-identity">
        <div className="tp-identity-icon"><span className="tp-type-icon tp-type-material" style={{ width: 42, height: 42, "--type-color": "#d79564" }}><Symbol size={21} strokeWidth={1.5} /></span></div>
        <div>
          <small>{Group.Label.toUpperCase()} · {Workspace.Label.toUpperCase()}{Tool.Shortcut ? " · " + Tool.Shortcut : ""}</small>
          <h1>{Tool.Label}</h1>
        </div>
      </div>
      <p className="to-hint">{Tool.Hint}</p>
      <Fields List={SettingsOf(Workspace.Key, Group.Key, Tool.Key)} Read={Read} Write={Write} />
      {Others.length > 1 && (
        <>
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
        </>
      )}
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

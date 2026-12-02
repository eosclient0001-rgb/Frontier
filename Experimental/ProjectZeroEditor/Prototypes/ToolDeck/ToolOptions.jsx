//============================================================================================================================================
//                                                              TOOLOPTIONS.JSX
//============================================================================================================================================
// 🧩 Right-click in the viewport: the current tool's own panel opens at the pointer. It shows the tool (icon, name, group, shortcut),
// its settings (ToolSettings.js, the same fields as the Inspector in a compact size), the other tools of its group to switch to, and
// two lines at the bottom: repeat the last one-shot command, and reset the tool's settings. Esc or a click outside closes it.

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RotateCcw, Repeat } from "lucide-react";
import { Fields } from "./Fields.jsx";
import { SettingsOf } from "./ToolSettings.js";
import "./ToolOptions.css";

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
      <div className="to" ref={Inside} style={{ left: Spot.X, top: Spot.Y }} role="dialog" aria-label="Tool settings">
        <p className="to-none">No tool is active in {Workspace.Label}. Pick one in the toolbar.</p>
      </div>,
      document.body,
    );
  const Symbol = Tool.Symbol;
  const Others = Group.Tools.filter((Each) => Each.Mode === "Tool");
  return createPortal(
    <div className={"to" + (Place.Ready ? " ready" : "")} ref={Inside} style={{ left: Place.Left, top: Place.Top }} role="dialog" aria-label={Tool.Label + " settings"} onContextMenu={(Event) => Event.preventDefault()}>
      <header className="to-head">
        <span className="to-icon"><Symbol size={17} strokeWidth={1.7} /></span>
        <span className="to-title"><strong>{Tool.Label}</strong><small>{Group.Label} · {Workspace.Label}</small></span>
        {Tool.Shortcut && <kbd className="td-key">{Tool.Shortcut}</kbd>}
      </header>
      <p className="to-hint">{Tool.Hint}</p>
      <Fields List={SettingsOf(Workspace.Key, Group.Key, Tool.Key)} Read={Read} Write={Write} Compact />
      {Others.length > 1 && (
        <div className="to-group">
          <small>{Group.Label}</small>
          <div>
            {Others.map((Each) =>
            {
              const Mark = Each.Symbol;
              return (
                <button key={Each.Key} type="button" className={Each.Key === Tool.Key ? "on" : ""} aria-pressed={Each.Key === Tool.Key} title={Each.Label + (Each.Shortcut ? ` (${Each.Shortcut})` : "")} onClick={() => Run(Group.Key, Each.Key)}>
                  <Mark size={15} strokeWidth={1.7} />
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="to-lines">
        <button type="button" disabled={!Last} onClick={() => { Run(Last.Group, Last.Tool); Close(); }}>
          <Repeat size={13} /><span>{Last ? "Repeat " + Last.Label : "Repeat last command"}</span>{Last?.Shortcut && <kbd className="td-key">{Last.Shortcut}</kbd>}
        </button>
        <button type="button" onClick={Reset}><RotateCcw size={13} /><span>Reset {Tool.Label.toLowerCase()} settings</span></button>
      </div>
    </div>,
    document.body,
  );
}

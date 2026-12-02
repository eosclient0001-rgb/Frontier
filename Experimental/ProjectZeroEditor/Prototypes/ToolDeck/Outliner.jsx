//============================================================================================================================================
//                                                               OUTLINER.JSX
//============================================================================================================================================
// 🧩 The workspace's own Outliner, laid out like the Project Zero editor's: title with subtitle, two tally tiles, search, folder rows
// that fold, thumbnail rows with a one-line summary and a visibility eye, and a footer of readouts. What it lists comes from the
// workspace (WorkspaceDocks.js): the level's pieces in Scene, the layer stack in Texture paint, plant species in Foliage, and so on.
// Layer stacks (Dock.Reorder) can be dragged into a new order. Arrow keys move the selection; Left and Right fold folders.

import React, { useMemo, useRef, useState } from "react";
import { Search, ChevronDown, Eye, EyeOff, GripVertical, SlidersHorizontal, Check, Minus } from "lucide-react";
import { Pictures, Swatch, SphereStyle } from "./Thumbs.js";
import "./Outliner.css";

// A row's or hero's picture: generated render, painted swatch, material sphere or icon tile.
export function Thumb({ Look, Read = (Key, Start) => Start, Start = {}, Size = 26 })
{
  if (Look.Picture) return <img className={"ol-thumb picture" + (Pictures[Look.Picture].startsWith("data:image/svg") ? " drawn" : "")} src={Pictures[Look.Picture]} alt="" width={Size} height={Size} draggable={false} />;
  if (Look.Swatch) return <img className="ol-thumb swatch" src={Swatch({ ...Look.Swatch, Colour: Read("colour", Start.colour ?? Look.Swatch.Colour) })} alt="" width={Size} height={Size} draggable={false} />;
  if (Look.Sphere)
  {
    const Spec = Look.Sphere === true
      ? { Albedo: Read("albedo", Start.albedo), Roughness: Read("roughness", Start.roughness) / 100, Metallic: Read("metallic", Start.metallic) / 100, Coat: Read("coat", Start.coat ?? 0) / 100, Glow: Read("glow", Start.glow ?? 0) }
      : Look.Sphere;
    return <i className="ol-thumb sphere" style={{ width: Size, height: Size, background: SphereStyle(Spec) }} />;
  }
  const Symbol = Look.Symbol;
  return <span className="ol-thumb symbol" style={{ width: Size, height: Size }}>{Symbol && <Symbol size={Math.round(Size * 0.55)} strokeWidth={1.6} />}</span>;
}

export function Outliner({ Dock, Ctx, Rows, Selected, Select, ReadRow, Hidden, ToggleHidden, Move })
{
  const [Query, AssignQuery] = useState("");
  const [Folded, AssignFolded] = useState({});
  const [Dragging, AssignDragging] = useState(null);
  const [Over, AssignOver] = useState(null);
  const List = useRef(null);
  const Needle = Query.trim().toLowerCase();
  // Rows shown: folders hide their members when folded; search keeps matches and their folders.
  const Shown = useMemo(() =>
  {
    let Folder = null;
    const Out = [];
    for (const Each of Rows)
    {
      if (Each.Folder) { Folder = Each; Out.push(Each); continue; }
      if (Needle && !(Each.Name + " " + Each.Meta).toLowerCase().includes(Needle)) continue;
      if (!Needle && Folder && Each.Depth > 0 && Folded[Folder.Id]) continue;
      Out.push(Each);
    }
    return Needle ? Out.filter((Each, At) => !Each.Folder || (Out[At + 1] && !Out[At + 1].Folder)) : Out;
  }, [Rows, Needle, Folded]);
  const Members = (Folder) =>
  {
    const At = Rows.indexOf(Folder);
    let Count = 0;
    for (let Next = At + 1; Next < Rows.length && !Rows[Next].Folder && Rows[Next].Depth > 0; Next++) Count++;
    return Count;
  };
  const Leaves = Rows.filter((Each) => !Each.Folder);
  const Tallies = Dock.Tallies || [
    { Label: "Visible", Count: () => Leaves.filter((Each) => !Hidden[Each.Id]).length, Lit: true },
    { Label: "Hidden", Count: () => Leaves.filter((Each) => Hidden[Each.Id]).length },
  ];
  const Steer = (Event) =>
  {
    const At = Shown.findIndex((Each) => Each.Id === Selected);
    if (Event.key === "ArrowDown" || Event.key === "ArrowUp")
    {
      Event.preventDefault();
      const Next = Shown[Math.max(0, Math.min(Shown.length - 1, At + (Event.key === "ArrowDown" ? 1 : -1)))];
      if (Next) { Select(Next.Id); requestAnimationFrame(() => List.current?.querySelector(`[data-row="${CSS.escape(Next.Id)}"]`)?.focus()); }
    }
    const Current = Shown[At];
    if (Current?.Folder && (Event.key === "ArrowLeft" || Event.key === "ArrowRight")) AssignFolded((Previous) => ({ ...Previous, [Current.Id]: Event.key === "ArrowLeft" }));
    if (Current && (Event.key === "h" || Event.key === "H") && !Current.Folder) ToggleHidden(Current.Id);
  };
  return (
    <div className="ol">
      <div className="ol-heading">
        <div>
          <h1>{Dock.Title}</h1>
          <small>{Dock.Subtitle(Ctx)}</small>
        </div>
        <button type="button" aria-label="Outliner options" title="Outliner options"><SlidersHorizontal size={14} /></button>
      </div>
      <div className="ol-tallies">
        {Tallies.map((Tally) => (
          <div key={Tally.Label} className={"ol-tally" + (Tally.Lit ? " lit" : "")}>
            <span className="ol-tally-disc">{Tally.Lit ? <Check size={13} /> : <Minus size={13} />}</span>
            <small>{Tally.Label}</small>
            <strong>{Tally.Count(Rows, Hidden)}</strong>
          </div>
        ))}
      </div>
      <label className="ol-search">
        <Search size={14} />
        <input value={Query} onChange={(Event) => AssignQuery(Event.target.value)} placeholder={"Search " + Dock.Title.toLowerCase()} aria-label={"Search " + Dock.Title} />
        {Query && <button type="button" onClick={() => AssignQuery("")} aria-label="Clear search">×</button>}
      </label>
      <div className="ol-rows" role="tree" aria-label={Dock.Title} ref={List} onKeyDown={Steer}>
        {Shown.map((Each) =>
        {
          if (Each.Folder)
          {
            const Closed = !!Folded[Each.Id] && !Needle;
            return (
              <div key={Each.Id} data-row={Each.Id} role="treeitem" aria-expanded={!Closed} aria-selected={Selected === Each.Id} tabIndex={0}
                className={"ol-row folder" + (Selected === Each.Id ? " selected" : "")} onClick={() => Select(Each.Id)} onDoubleClick={() => AssignFolded((Previous) => ({ ...Previous, [Each.Id]: !Previous[Each.Id] }))}>
                <button type="button" className={"ol-fold" + (Closed ? " closed" : "")} aria-label={(Closed ? "Unfold " : "Fold ") + Each.Name}
                  onClick={(Event) => { Event.stopPropagation(); AssignFolded((Previous) => ({ ...Previous, [Each.Id]: !Previous[Each.Id] })); }}>
                  <ChevronDown size={12} />
                </button>
                <span className="ol-folder-mark" />
                <span className="ol-identity"><span className="ol-name">{Each.Name}</span><small>{Each.Meta}</small></span>
                <em className="ol-count">{Members(Each)}</em>
              </div>
            );
          }
          const Off = !!Hidden[Each.Id];
          const Reorder = Dock.Reorder && !Needle;
          return (
            <div key={Each.Id} data-row={Each.Id} role="treeitem" aria-selected={Selected === Each.Id} tabIndex={0}
              className={"ol-row" + (Selected === Each.Id ? " selected" : "") + (Off ? " off" : "") + (Over === Each.Id && Dragging && Dragging !== Each.Id ? " drop" : "") + (Dragging === Each.Id ? " dragging" : "")}
              style={{ "--depth": Each.Depth }}
              onClick={() => Select(Each.Id)}
              draggable={Reorder}
              onDragStart={Reorder ? (Event) => { AssignDragging(Each.Id); Event.dataTransfer.effectAllowed = "move"; Event.dataTransfer.setData("text/plain", Each.Id); } : undefined}
              onDragOver={Reorder ? (Event) => { Event.preventDefault(); if (Over !== Each.Id) AssignOver(Each.Id); } : undefined}
              onDrop={Reorder ? (Event) => { Event.preventDefault(); if (Dragging && Dragging !== Each.Id) Move(Dragging, Each.Id); AssignDragging(null); AssignOver(null); } : undefined}
              onDragEnd={Reorder ? () => { AssignDragging(null); AssignOver(null); } : undefined}
            >
              {Reorder ? <GripVertical size={12} className="ol-grip" /> : <span className="ol-fold placeholder" />}
              <Thumb Look={Each} Read={(Key, Start) => ReadRow(Each.Id, Key, Start)} Start={Each.Start} Size={Each.Swatch || Each.Sphere ? 26 : 28} />
              <span className="ol-identity">
                <span className="ol-name">{Each.Name}</span>
                <small>{Dock.Reorder && ReadRow(Each.Id, "opacity", Each.Start.opacity ?? 100) !== 100 ? `${Each.Meta} · ${ReadRow(Each.Id, "opacity", Each.Start.opacity ?? 100)}%` : Each.Meta}</small>
              </span>
              <button type="button" className="ol-eye" aria-label={(Off ? "Show " : "Hide ") + Each.Name} aria-pressed={!Off}
                onClick={(Event) => { Event.stopPropagation(); ToggleHidden(Each.Id); }}>
                {Off ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
            </div>
          );
        })}
        {!Shown.length && <p className="ol-empty">Nothing matches “{Query}”</p>}
      </div>
      <footer className="ol-footer">
        {Dock.Footer.map(([Label, Text]) => <span key={Label}><small>{Label}</small><b>{Text}</b></span>)}
      </footer>
    </div>
  );
}

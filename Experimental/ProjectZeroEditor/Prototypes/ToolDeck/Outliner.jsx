//============================================================================================================================================
//                                                               OUTLINER.JSX
//============================================================================================================================================
// 🧩 The workspace's own Outliner, ported from Alloy's layer stack (TextureLayerStack) as is: document tab,
// light heading with the count and round add buttons, the Visible / Hidden tiles (press one to show only those rows), the round search,
// the order caption, rows with grip, disclosure, thumbnail, name, summary line, eye and lock, the command strip, Alloy's locked
// "Layer 0" row in Texture paint, the readout footer and the drag divider that resizes the dock (240–360 px, as in Alloy).
// What it lists comes from the workspace (WorkspaceDocks.js): the level's pieces in Scene, the layer stack in Texture paint, plant
// species in Foliage, and so on. Layer stacks (Dock.Reorder) can be dragged or stepped into a new order.
// Keys: arrows move the selection, Left / Right fold folders, H hides, L locks, Ctrl+D copies, Delete removes.

import React, { useMemo, useRef, useState } from "react";
import {
  Search, ChevronRight, ChevronDown, Eye, EyeOff, GripVertical, Check, Plus, FolderPlus, Folder, FolderOpen, LockKeyhole, LockKeyholeOpen,
  ArrowUp, ArrowDown, Copy, Trash2,
} from "lucide-react";
import { Pictures, Swatch, SphereStyle } from "./Thumbs.js";

// Alloy's layer-type colours (folder, decal, paint, fill, material, generator); a row type always gets the same one.
const Tones = ["#bfac88", "#c4aa7a", "#d79564", "#779cd1", "#aa98d0", "#78ab96"];
const ToneOf = (Type = "") => (Type === "Folder" ? Tones[0] : Tones[1 + ([...Type].reduce((Sum, Letter) => Sum + Letter.charCodeAt(0), 0) % 5)]);

// A row's or the inspector's picture in Alloy's markup: a rounded thumbnail (render, painted swatch, material sphere) or a type icon tile.
export function Thumb({ Look, Read = (Key, Start) => Start, Start = {}, Size = 34, Open = false })
{
  if (Look.Picture) return <span className="tp-layer-thumbnail ol-picture" style={{ width: Size, height: Size }}><img src={Pictures[Look.Picture]} alt="" draggable={false} /></span>;
  if (Look.Swatch) return <span className="tp-layer-thumbnail" style={{ width: Size, height: Size }}><img src={Swatch({ ...Look.Swatch, Colour: Read("colour", Start.colour ?? Look.Swatch.Colour) })} alt="" draggable={false} /></span>;
  if (Look.Sphere)
  {
    const Spec = Look.Sphere === true
      ? { Albedo: Read("albedo", Start.albedo), Roughness: Read("roughness", Start.roughness) / 100, Metallic: Read("metallic", Start.metallic) / 100, Coat: Read("coat", Start.coat ?? 0) / 100, Glow: Read("glow", Start.glow ?? 0) }
      : Look.Sphere;
    return <span className="tp-layer-thumbnail ol-sphere" style={{ width: Size, height: Size }}><i style={{ background: SphereStyle(Spec) }} /></span>;
  }
  const Symbol = Look.Folder ? (Open ? FolderOpen : Folder) : Look.Symbol;
  return (
    <span className={"tp-type-icon tp-type-" + (Look.Folder ? "folder" : "material")} style={{ width: Size, height: Size, "--type-color": Look.Tint || ToneOf(Look.Folder ? "Folder" : Look.Type) }} aria-hidden="true">
      {Symbol && <Symbol size={Size * 0.5} strokeWidth={1.5} />}
    </span>
  );
}

export function Outliner({ Workspace, Dock, Ctx, Rows, Selected, Select, ReadRow, NameOf, Hidden, ToggleHidden, Locked, ToggleLocked, Move, Shift, Copy: CopyRow, Remove, Width, AssignWidth, Layers = null })
{
  const [Query, AssignQuery] = useState("");
  const [Folded, AssignFolded] = useState({});
  const [Only, AssignOnly] = useState(null);
  const [Dragging, AssignDragging] = useState(null);
  const [Over, AssignOver] = useState(null);
  const [Opened, AssignOpened] = useState(false);
  const [Chooser, AssignChooser] = useState(false);
  const [LayerNeedle, AssignLayerNeedle] = useState("");
  const List = useRef(null);
  const Needle = Query.trim().toLowerCase();
  const Leaves = Rows.filter((Each) => !Each.Folder);
  // Rows shown: folders hide their members when folded; search and the Visible / Hidden tiles keep matches and their folders.
  const Shown = useMemo(() =>
  {
    let Folder = null;
    const Out = [];
    for (const Each of Rows)
    {
      if (Each.Folder) { Folder = Each; Out.push(Each); continue; }
      if (Needle && !(NameOf(Each) + " " + Each.Meta).toLowerCase().includes(Needle)) continue;
      if (Only === "visible" && Hidden[Each.Id]) continue;
      if (Only === "hidden" && !Hidden[Each.Id]) continue;
      if (!Needle && !Only && Folder && Each.Depth > 0 && Folded[Folder.Id]) continue;
      Out.push(Each);
    }
    return Needle || Only ? Out.filter((Each, At) => !Each.Folder || (Out[At + 1] && !Out[At + 1].Folder)) : Out;
  }, [Rows, Needle, Folded, Only, Hidden, NameOf]);
  const Members = (Folder) =>
  {
    const At = Rows.indexOf(Folder);
    let Count = 0;
    for (let Next = At + 1; Next < Rows.length && !Rows[Next].Folder && Rows[Next].Depth > 0; Next++) Count++;
    return Count;
  };
  const Visible = Leaves.filter((Each) => !Hidden[Each.Id]).length;
  const Chosen = Rows.find((Each) => Each.Id === Selected);
  const Movable = Dock.Reorder && Chosen && !Chosen.Folder;
  const At = Movable ? Leaves.indexOf(Chosen) : -1;
  const Steer = (Event) =>
  {
    if (Event.target.tagName === "INPUT") return;
    const Here = Shown.findIndex((Each) => Each.Id === Selected);
    if (Event.key === "ArrowDown" || Event.key === "ArrowUp")
    {
      Event.preventDefault();
      const Next = Shown[Math.max(0, Math.min(Shown.length - 1, Here + (Event.key === "ArrowDown" ? 1 : -1)))];
      if (Next) { Select(Next.Id); requestAnimationFrame(() => List.current?.querySelector(`[data-row="${CSS.escape(Next.Id)}"] .tp-layer-select`)?.focus()); }
    }
    const Current = Shown[Here];
    if (!Current) return;
    if (Current.Folder && (Event.key === "ArrowLeft" || Event.key === "ArrowRight")) AssignFolded((Previous) => ({ ...Previous, [Current.Id]: Event.key === "ArrowLeft" }));
    if (Current.Folder) return;
    if (Event.key === "h" || Event.key === "H") ToggleHidden(Current.Id);
    if (Event.key === "l" || Event.key === "L") ToggleLocked(Current.Id);
    if ((Event.key === "d" || Event.key === "D") && (Event.ctrlKey || Event.metaKey)) { Event.preventDefault(); CopyRow(Current.Id); }
    if (Event.key === "Delete") Remove(Current.Id);
  };
  // The divider on the dock's right edge resizes it, as in Alloy.
  const Resize = (Event) =>
  {
    Event.preventDefault();
    const Bar = Event.currentTarget, From = Event.clientX, Start = Width;
    Bar.setPointerCapture(Event.pointerId);
    const Follow = (Next) => AssignWidth(Math.max(240, Math.min(360, Start + Next.clientX - From)));
    const Stop = () => { Bar.removeEventListener("pointermove", Follow); Bar.removeEventListener("pointerup", Stop); Bar.removeEventListener("lostpointercapture", Stop); };
    Bar.addEventListener("pointermove", Follow);
    Bar.addEventListener("pointerup", Stop);
    Bar.addEventListener("lostpointercapture", Stop);
  };
  const WorkspaceSymbol = Workspace.Symbol;
  return (
    <aside className="layer-stack-panel tp-dock tp-layers-dock" aria-label={Dock.Title}>
      <div className="alloy-dock-tab tp-tab-strip">
        <div className="tp-document-tab active"><WorkspaceSymbol size={12} /><span>{Dock.Tab || Dock.Title}</span></div>
      </div>
      <div className="tp-pane-heading">
        <h1 title={Dock.Subtitle(Ctx)}>{Dock.Title}</h1>
        <small>{Leaves.length} / {Rows.length}</small>
        <button type="button" className="tp-round-icon tp-new-folder" aria-label="New folder" title="New folder · not part of this prototype" disabled><FolderPlus size={16} /></button>
        <button type="button" className="tp-round-icon" aria-label={"Copy " + (Chosen ? NameOf(Chosen) : "")} title="Add a copy of the selection · Ctrl D" disabled={!Chosen || Chosen.Folder} onClick={() => CopyRow(Selected)}><Plus size={18} /></button>
      </div>
      <div className="tp-layer-stats">
        <button type="button" aria-label="Visible rows" aria-pressed={Only === "visible"} onClick={() => AssignOnly(Only === "visible" ? null : "visible")}>
          <span className="tp-status-disc "><Check size={12} /></span><small>Visible</small><strong>{String(Visible).padStart(2, "0")}</strong>
        </button>
        <button type="button" aria-label="Hidden rows" aria-pressed={Only === "hidden"} onClick={() => AssignOnly(Only === "hidden" ? null : "hidden")}>
          <span className="tp-status-disc muted"><EyeOff size={12} /></span><small>Hidden</small><strong>{String(Leaves.length - Visible).padStart(2, "0")}</strong>
        </button>
      </div>
      <div className="tp-layer-search">
        <label><Search size={14} /><input aria-label={"Find in " + Dock.Title} placeholder={Dock.Find || "Find a row…"} value={Query} onChange={(Event) => AssignQuery(Event.target.value)} /></label>
      </div>
      {Layers && Layers.List.length > 0 && (
        <div className="ol-loader">
          <button type="button" className={"ol-layer" + (Chooser ? " open" : "")} aria-haspopup="listbox" aria-expanded={Chooser} title="Load a layer (a collection assigned in the Scene workspace); the outliner then lists only its pieces" onClick={() => AssignChooser(!Chooser)}>
            <span className="ol-layer-tint" style={{ background: Layers.Loaded ? Layers.Loaded.Tint : "#3a3a3a" }} />
            <span className="ol-layer-name">
              <strong>{Layers.Loaded ? Layers.Loaded.Name : "Whole level"}</strong>
              <small>{Layers.Loaded ? `${Layers.Loaded.Count} piece${Layers.Loaded.Count === 1 ? "" : "s"} in this layer` : `${Layers.List.length} layer${Layers.List.length === 1 ? "" : "s"} available`}</small>
            </span>
            <ChevronDown size={12} />
          </button>
          {Chooser && (
            <div className="ol-chooser" role="listbox" aria-label={"Layers for " + Workspace.Label}>
              {Layers.List.length > 4 && (
                <label className="ol-chooser-find"><Search size={11} /><input autoFocus aria-label="Filter layers" placeholder="Filter layers…" value={LayerNeedle} onChange={(Event) => AssignLayerNeedle(Event.target.value)} /></label>
              )}
              <button type="button" role="option" aria-selected={!Layers.Loaded} className={"ol-chooser-row" + (!Layers.Loaded ? " on" : "")} onClick={() => { Layers.Load(null); AssignChooser(false); AssignLayerNeedle(""); }}>
                <span className="ol-layer-tint" style={{ background: "#3a3a3a" }} />
                <span><strong>Whole level</strong><small>every piece</small></span>
              </button>
              {Layers.List.filter((Each) => !LayerNeedle.trim() || Each.Name.toLowerCase().includes(LayerNeedle.trim().toLowerCase())).map((Each) => (
                <button key={Each.Key} type="button" role="option" aria-selected={Layers.Loaded?.Key === Each.Key} className={"ol-chooser-row" + (Layers.Loaded?.Key === Each.Key ? " on" : "")} onClick={() => { Layers.Load(Each.Key); AssignChooser(false); AssignLayerNeedle(""); }}>
                  <span className="ol-layer-tint" style={{ background: Each.Tint }} />
                  <span><strong>{Each.Name}</strong><small>{Each.Count} piece{Each.Count === 1 ? "" : "s"}{Workspace.Key === "Scene" ? " · " + Each.Workspace : ""}</small></span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="tp-layer-order"><span>{Dock.Order || (Dock.Reorder ? "TOP → BOTTOM" : "BY FOLDER")}</span><span>{Shown.filter((Each) => !Each.Folder).length} shown</span></div>
      <div className={"tp-layer-list " + (Dragging ? "is-layer-dragging" : "")} role="tree" aria-label={Dock.Title} ref={List} onKeyDown={Steer}>
        {Shown.map((Each) =>
        {
          const Name = NameOf(Each);
          if (Each.Folder)
          {
            const Closed = !!Folded[Each.Id] && !Needle && !Only;
            const Fold = () => AssignFolded((Previous) => ({ ...Previous, [Each.Id]: !Previous[Each.Id] }));
            return (
              <div key={Each.Id} className="tp-layer-group" role="none" style={{ "--layer-depth": 0 }}>
                <div role="treeitem" aria-selected={Selected === Each.Id} aria-expanded={!Closed} aria-level={1} className={"tp-layer-row " + (Selected === Each.Id ? "selected" : "")} data-row={Each.Id} style={{ "--layer-depth": 0 }}>
                  <button type="button" className="tp-layer-drag" aria-label={"Drag " + Name} disabled><GripVertical size={12} /></button>
                  <button type="button" className="tp-disclosure" aria-label={(Closed ? "Expand " : "Collapse ") + Name} aria-expanded={!Closed} onClick={Fold}>{Closed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}</button>
                  <button type="button" className="tp-layer-select" aria-label={"Select " + Name} onClick={() => Select(Each.Id)} onDoubleClick={Fold}>
                    <Thumb Look={Each} Open={!Closed} Size={34} />
                    <span><strong>{Name}</strong><small>{Each.Meta} · {Members(Each)} inside</small></span>
                  </button>
                </div>
              </div>
            );
          }
          const Off = !!Hidden[Each.Id];
          const Shut = !!Locked[Each.Id];
          const Reorder = Dock.Reorder && !Needle && !Only;
          const Depth = Math.min(Each.Depth, 1);
          return (
            <div key={Each.Id} className="tp-layer-group" role="none" style={{ "--layer-depth": Depth }}>
              <div role="treeitem" aria-selected={Selected === Each.Id} aria-level={Depth + 1} data-row={Each.Id} style={{ "--layer-depth": Depth }}
                className={"tp-layer-row " + (Selected === Each.Id ? "selected " : "") + (Off ? "hidden-row " : "") + (Over === Each.Id && Dragging && Dragging !== Each.Id ? "drop-before" : "")}
                draggable={Reorder}
                onDragStart={Reorder ? (Event) => { AssignDragging(Each.Id); Event.dataTransfer.effectAllowed = "move"; Event.dataTransfer.setData("text/plain", Each.Id); } : undefined}
                onDragOver={Reorder ? (Event) => { Event.preventDefault(); if (Over !== Each.Id) AssignOver(Each.Id); } : undefined}
                onDrop={Reorder ? (Event) => { Event.preventDefault(); if (Dragging && Dragging !== Each.Id) Move(Dragging, Each.Id); AssignDragging(null); AssignOver(null); } : undefined}
                onDragEnd={Reorder ? () => { AssignDragging(null); AssignOver(null); } : undefined}
              >
                <button type="button" className="tp-layer-drag" aria-label={"Drag " + Name} title={Reorder ? "Drag to reorder" : "This list keeps its own order"} disabled={!Reorder}><GripVertical size={12} /></button>
                <button type="button" className="tp-disclosure" aria-label={"Expand " + Name} tabIndex={-1} disabled><ChevronRight size={12} /></button>
                <button type="button" className="tp-layer-select" aria-label={"Select " + Name} onClick={() => Select(Each.Id)}>
                  <Thumb Look={Each} Read={(Key, Start) => ReadRow(Each.Id, Key, Start)} Start={Each.Start} Size={34} />
                  <span>
                    <strong>{Name}</strong>
                    <small>{Dock.Reorder ? `${Each.Meta} · ${ReadRow(Each.Id, "opacity", Each.Start.opacity ?? 100)}%` : Each.Meta}</small>
                  </span>
                </button>
                <button type="button" className="tp-layer-eye" aria-label={(Off ? "Show " : "Hide ") + Name} title={Off ? "Show" : "Hide"} onClick={() => ToggleHidden(Each.Id)}>{Off ? <EyeOff size={13} /> : <Eye size={13} />}</button>
                <button type="button" className={"tp-layer-lock " + (Shut ? "locked" : "")} aria-label={(Shut ? "Unlock " : "Lock ") + Name} title={Shut ? "Unlock" : "Lock"} onClick={() => ToggleLocked(Each.Id)}>{Shut ? <LockKeyhole size={12} /> : <LockKeyholeOpen size={12} />}</button>
              </div>
            </div>
          );
        })}
        {!Shown.length && <div className="tp-bottom-drop ol-none">Nothing matches{Query ? ` “${Query}”` : ""}</div>}
      </div>
      <div className="tp-layer-commands" role="toolbar" aria-label="Row commands">
        <button type="button" aria-label="Move up" title={Movable ? "Move up" : "Only layer stacks reorder"} disabled={!Movable || At <= 0} onClick={() => Shift(Selected, -1)}><ArrowUp size={15} /></button>
        <button type="button" aria-label="Move down" title={Movable ? "Move down" : "Only layer stacks reorder"} disabled={!Movable || At >= Leaves.length - 1} onClick={() => Shift(Selected, 1)}><ArrowDown size={15} /></button>
        <span />
        <button type="button" aria-label="Copy" title="Copy · Ctrl/⌘ D" disabled={!Chosen || Chosen.Folder} onClick={() => CopyRow(Selected)}><Copy size={14} /></button>
        <button type="button" aria-label={Chosen && Hidden[Selected] ? "Show" : "Hide"} title="Hide or show · H" disabled={!Chosen || Chosen.Folder} onClick={() => ToggleHidden(Selected)}>{Chosen && Hidden[Selected] ? <EyeOff size={14} /> : <Eye size={14} />}</button>
        <button type="button" aria-label={Chosen && Locked[Selected] ? "Unlock" : "Lock"} title="Lock or unlock · L" disabled={!Chosen || Chosen.Folder} onClick={() => ToggleLocked(Selected)}>{Chosen && Locked[Selected] ? <LockKeyhole size={14} /> : <LockKeyholeOpen size={14} />}</button>
        <button type="button" aria-label="Remove" title="Remove · Delete" disabled={!Chosen || Chosen.Folder} onClick={() => Remove(Selected)}><Trash2 size={14} /></button>
      </div>
      {Dock.Fallback && (
        <div className="tp-fallback-layer" aria-label={Dock.Fallback.Label} data-fallback-active="true">
          <button type="button" aria-label={Dock.Fallback.Label} aria-expanded={Opened} onClick={() => AssignOpened(!Opened)} title={Dock.Fallback.Note}>
            <i className="tp-fallback-white" /><LockKeyhole size={12} /><span>{Dock.Fallback.Label}</span><small>Auto</small><ChevronDown size={12} />
          </button>
          {Opened && <p className="ol-fallback-note">{Dock.Fallback.Note}</p>}
        </div>
      )}
      <footer className="tp-pane-footer">
        {Dock.Footer.map(([Label, Text]) => <span key={Label}><small>{Label}</small><b>{Text}</b></span>)}
      </footer>
      <div className="tp-dock-divider" role="separator" aria-label={"Resize " + Dock.Title} aria-orientation="vertical" aria-valuemin={240} aria-valuemax={360} aria-valuenow={Width} tabIndex={0}
        onPointerDown={Resize} onKeyDown={(Event) => { if (Event.key === "ArrowLeft") AssignWidth(Math.max(240, Width - 8)); if (Event.key === "ArrowRight") AssignWidth(Math.min(360, Width + 8)); }} />
    </aside>
  );
}

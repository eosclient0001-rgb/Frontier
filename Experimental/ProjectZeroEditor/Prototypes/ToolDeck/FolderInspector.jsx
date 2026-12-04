//============================================================================================================================================
//                                                            FOLDERINSPECTOR.JSX
//============================================================================================================================================
// 🧩 The folder / collection inspector, in the Project Zero editor's design (its FolderInspector and the Frontier editor's folder
// panel): a folder is a manifest, not two switches. Top down: a hierarchy hero (canvas tree — tinted root, branches to the members,
// drawn like the editor's), a contents card (big count, direct children, nested folders, levels below), Visible / Hidden tiles that
// filter the browser, a composition card (type stack plus a row per type, click to filter), a searchable and sortable paged browser
// with per-entry eyes, and a collection-state card (branch visible / locked, collection accent tint, show-all / hide-all).
// Members arrive as { Row, Depth } from the workspace's dock (folder children, or the collection's pieces); eyes and selection call
// the dock's own handlers, so everything lands in History.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search, Eye, EyeOff, ChevronLeft, ChevronRight, Layers } from "lucide-react";

// Alloy's layer-type colours, the same six the Outliner's rows use.
const Tones = ["#bfac88", "#c4aa7a", "#d79564", "#779cd1", "#aa98d0", "#78ab96"];
const ToneOf = (Type = "") => (Type === "Folder" ? Tones[0] : Tones[1 + ([...Type].reduce((Sum, Letter) => Sum + Letter.charCodeAt(0), 0) % 5)]);

// The hierarchy hero: root at the left, bezier branch per member, dots tinted by type — the Frontier editor's folder tree drawing.
function Hero({ Name, Members, Tint, Hidden })
{
  const Canvas = useRef(null);
  useEffect(() =>
  {
    const Box = Canvas.current;
    if (!Box) return;
    const Ratio = Math.min(devicePixelRatio || 1, 2);
    const Width = Box.clientWidth || 290, Height = 132;
    Box.width = Width * Ratio;
    Box.height = Height * Ratio;
    const Pen = Box.getContext("2d");
    Pen.setTransform(Ratio, 0, 0, Ratio, 0, 0);
    Pen.clearRect(0, 0, Width, Height);
    Pen.fillStyle = "#0d0d0d";
    Pen.fillRect(0, 0, Width, Height);
    const X0 = 18, RootY = Height / 2;
    Pen.strokeStyle = "rgba(255,255,255,0.12)";
    Pen.lineWidth = 1;
    Pen.beginPath();
    Pen.moveTo(X0 + 9, RootY);
    Pen.lineTo(Width - 15, RootY);
    Pen.stroke();
    Pen.fillStyle = Tint;
    Pen.beginPath();
    Pen.arc(X0, RootY, 6, 0, Math.PI * 2);
    Pen.fill();
    const List = Members.slice(0, 8);
    const Step = (Height - 28) / Math.max(1, List.length);
    List.forEach(({ Row }, At) =>
    {
      const Y = 14 + Step * (At + 0.5), BranchX = 70;
      Pen.strokeStyle = "rgba(255,255,255,0.15)";
      Pen.beginPath();
      Pen.moveTo(X0 + 6, RootY);
      Pen.bezierCurveTo(42, RootY, 42, Y, BranchX, Y);
      Pen.stroke();
      Pen.fillStyle = ToneOf(Row.Type);
      Pen.beginPath();
      Pen.arc(BranchX, Y, Row.Folder ? 4.5 : 3, 0, Math.PI * 2);
      Pen.fill();
      Pen.fillStyle = Hidden[Row.Id] ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.72)";
      Pen.font = "9px 'DM Sans', ui-sans-serif, system-ui";
      Pen.textAlign = "left";
      Pen.fillText(Row.Name.slice(0, 22), BranchX + 9, Y + 3);
    });
    if (Members.length > 8)
    {
      Pen.fillStyle = "rgba(255,255,255,0.35)";
      Pen.textAlign = "right";
      Pen.fillText(`+ ${Members.length - 8} more`, Width - 16, Height - 18);
    }
    Pen.fillStyle = "rgba(255,255,255,0.25)";
    Pen.font = "8px 'DM Sans', ui-sans-serif, system-ui";
    Pen.textAlign = "right";
    Pen.fillText("ROOT  /  MEMBERS", Width - 10, Height - 7);
  }, [Members, Tint, Hidden]);
  return (
    <section className="tp-property-block fi-hero">
      <h2><i />Hierarchy <small>{Name}</small></h2>
      <canvas ref={Canvas} aria-label={Name + " hierarchy"} />
    </section>
  );
}

export function FolderInspector({ Chosen, Name, Members, Hidden, ToggleHidden, Select, Read, Write, Locked: Shut })
{
  const [Query, AssignQuery] = useState("");
  const [Type, AssignType] = useState("all");
  const [Scope, AssignScope] = useState("all");
  const [Visible, AssignVisible] = useState("all");
  const [Sort, AssignSort] = useState("name");
  const [Page, AssignPage] = useState(0);
  const Tint = Read("tint", "#9bacb4");
  const BranchVisible = Read("visible", true);
  const BranchLocked = Read("locked", false);
  const Count = Members.length;
  const Folders = Members.filter(({ Row }) => Row.Folder).length;
  const Depths = Math.max(1, ...Members.map(({ Depth }) => Depth));
  const ShownCount = Members.filter(({ Row }) => !Hidden[Row.Id]).length;
  const Types = useMemo(() =>
  {
    const ByType = new Map();
    for (const { Row } of Members) ByType.set(Row.Type, (ByType.get(Row.Type) || 0) + 1);
    return [...ByType.entries()].sort((A, B) => B[1] - A[1]);
  }, [Members]);
  const Found = useMemo(() =>
  {
    const Needle = Query.trim().toLowerCase();
    const List = Members.filter(({ Row, Depth }) =>
      (Scope === "all" || Depth === 1) &&
      (Type === "all" || Row.Type === Type) &&
      (Visible === "all" || !Hidden[Row.Id] === (Visible === "visible")) &&
      (!Needle || (Row.Name + " " + (Row.Meta || "")).toLowerCase().includes(Needle)));
    return List.sort((A, B) => Sort === "type" ? A.Row.Type.localeCompare(B.Row.Type) || A.Row.Name.localeCompare(B.Row.Name) : Sort === "depth" ? A.Depth - B.Depth || A.Row.Name.localeCompare(B.Row.Name) : A.Row.Name.localeCompare(B.Row.Name, undefined, { numeric: true }));
  }, [Members, Query, Type, Scope, Visible, Sort, Hidden]);
  const Per = 8;
  const Pages = Math.max(1, Math.ceil(Found.length / Per));
  const Here = Math.min(Page, Pages - 1);
  const PageRows = Found.slice(Here * Per, (Here + 1) * Per);
  const Filter = (Set, Value) => { Set(Value); AssignPage(0); };
  // One control for the whole branch: show or hide every member.
  const SetAll = (Show) => Members.forEach(({ Row }) => { if (!Row.Folder && !Hidden[Row.Id] !== Show) ToggleHidden(Row.Id); });
  return (
    <>
      <Hero Name={Name} Members={Members} Tint={Tint} Hidden={Hidden} />
      <section className="tp-property-block fi-total">
        <h2><i className="warm" />Contents <small>including nested</small></h2>
        <div className="fi-count"><b>{Count}</b><small>entries</small></div>
        <div className="fi-facts">
          <div><b>{Count - Folders}</b><span>Leaves</span></div>
          <div><b>{Folders}</b><span>Folders</span></div>
          <div><b>{Depths}</b><span>Levels</span></div>
        </div>
      </section>
      <div className="fi-tiles">
        <button type="button" aria-pressed={Visible === "visible"} onClick={() => Filter(AssignVisible, Visible === "visible" ? "all" : "visible")}>
          <i className="fi-dot" />Visible<strong>{String(ShownCount).padStart(2, "0")}</strong>
        </button>
        <button type="button" aria-pressed={Visible === "hidden"} onClick={() => Filter(AssignVisible, Visible === "hidden" ? "all" : "hidden")}>
          <i className="fi-dot muted" />Hidden<strong>{String(Count - ShownCount).padStart(2, "0")}</strong>
        </button>
      </div>
      <section className="tp-property-block fi-comp">
        <h2><i />Composition <small>{Types.length} type{Types.length === 1 ? "" : "s"}</small></h2>
        <div className="fi-stack" aria-label="Type distribution">
          {Types.map(([Key, N], At) => <button key={Key} type="button" style={{ flex: N, background: Tones[(At + 1) % Tones.length] }} title={`${Key}: ${N}`} aria-label={`Filter ${Key}`} onClick={() => Filter(AssignType, Type === Key ? "all" : Key)} />)}
        </div>
        <div className="fi-types">
          {Types.map(([Key, N], At) => (
            <button key={Key} type="button" aria-pressed={Type === Key} onClick={() => Filter(AssignType, Type === Key ? "all" : Key)}>
              <i style={{ background: Tones[(At + 1) % Tones.length] }} /><span>{Key}</span><b>{N}</b>
            </button>
          ))}
          {!Count && <p>This folder is empty. New members appear here.</p>}
        </div>
      </section>
      <section className="tp-property-block fi-browse">
        <h2><i className="warm" />Browse contents <small>{Found.length} match{Found.length === 1 ? "" : "es"}</small></h2>
        <label className="fi-search"><Search size={12} /><input type="search" aria-label="Search folder contents" placeholder="Name or summary…" value={Query} onChange={(Event) => Filter(AssignQuery, Event.target.value)} /></label>
        <div className="fi-filters">
          <label>Scope
            <select aria-label="Scope" value={Scope} onChange={(Event) => Filter(AssignScope, Event.target.value)}>
              <option value="all">All members</option>
              <option value="direct">Direct only</option>
            </select>
          </label>
          <label>Sort
            <select aria-label="Sort" value={Sort} onChange={(Event) => Filter(AssignSort, Event.target.value)}>
              <option value="name">Name A–Z</option>
              <option value="type">Type</option>
              <option value="depth">Depth</option>
            </select>
          </label>
        </div>
        <div className="fi-results" role="list" aria-label={Name + " contents"}>
          {PageRows.map(({ Row }) => (
            <div key={Row.Id} role="listitem" className={"fi-entry" + (Hidden[Row.Id] ? " off" : "")}>
              <button type="button" className="fi-entry-name" onClick={() => Select(Row.Id)} title={Row.Meta || Row.Name}>
                <i style={{ background: ToneOf(Row.Type) }} />
                <span><b>{Row.Name}</b><small>{Row.Type} · {Row.Meta || "—"}</small></span>
              </button>
              {!Row.Folder && (
                <button type="button" className="fi-eye" aria-label={(Hidden[Row.Id] ? "Show " : "Hide ") + Row.Name} onClick={() => ToggleHidden(Row.Id)}>
                  {Hidden[Row.Id] ? <EyeOff size={12} /> : <Eye size={12} />}
                </button>
              )}
            </div>
          ))}
          {!Found.length && (
            <div className="fi-empty">
              No matching entries.
              <button type="button" onClick={() => { AssignQuery(""); AssignType("all"); AssignScope("all"); AssignVisible("all"); AssignPage(0); }}>Clear filters</button>
            </div>
          )}
        </div>
        {Pages > 1 && (
          <footer className="fi-pages">
            <span>{Here * Per + 1}–{Math.min((Here + 1) * Per, Found.length)} of {Found.length}</span>
            <div>
              <button type="button" aria-label="Previous page" disabled={!Here} onClick={() => AssignPage(Here - 1)}><ChevronLeft size={12} /></button>
              <span>{Here + 1} / {Pages}</span>
              <button type="button" aria-label="Next page" disabled={Here + 1 >= Pages} onClick={() => AssignPage(Here + 1)}><ChevronRight size={12} /></button>
            </div>
          </footer>
        )}
      </section>
      <section className="tp-property-block fi-state">
        <h2><i />Collection state <small>One control for the whole branch</small></h2>
        <div className="bk-target-list">
          <label>
            <input type="checkbox" checked={!!BranchVisible} disabled={Shut} onChange={() => Write("visible", !BranchVisible, "Branch " + (!BranchVisible ? "visible" : "hidden"))} aria-label="Branch visible" />
            <span>Branch visible</span>
            <small>{BranchVisible ? "On" : "Off"}</small>
          </label>
          <label>
            <input type="checkbox" checked={!!BranchLocked} disabled={Shut} onChange={() => Write("locked", !BranchLocked, "Branch " + (!BranchLocked ? "locked" : "unlocked"))} aria-label="Branch locked" />
            <span>Branch locked</span>
            <small>{BranchLocked ? "On" : "Off"}</small>
          </label>
        </div>
        <div className="fi-branch-actions">
          <button type="button" disabled={Shut || !Members.some(({ Row }) => Hidden[Row.Id])} onClick={() => SetAll(true)}><Eye size={12} /> Show all</button>
          <button type="button" disabled={Shut || !Members.some(({ Row }) => !Row.Folder && !Hidden[Row.Id])} onClick={() => SetAll(false)}><EyeOff size={12} /> Hide all</button>
        </div>
        <div className="color-control">
          <div className="field-label"><label>Collection accent</label><span className="muted-label">identity only</span></div>
          <div className="color-field">
            <label className="tint-swatch" style={{ background: Tint }}>
              <input type="color" value={Tint} disabled={Shut} onChange={(Event) => Write("tint", Event.target.value, "Accent → " + Event.target.value)} aria-label="Collection tint" />
            </label>
            <input aria-label="Collection tint hex" maxLength={7} value={String(Tint).toUpperCase()} disabled={Shut}
              onChange={(Event) => { if (/^#[0-9a-f]{6}$/i.test(Event.target.value)) Write("tint", Event.target.value, "Accent → " + Event.target.value); }} />
          </div>
        </div>
        <p className="fi-note"><Layers size={11} /> {Name} holds {Count - Folders} leaf entr{Count - Folders === 1 ? "y" : "ies"}. Visibility here is the folder's own flag; the members' eyes are their own.</p>
      </section>
    </>
  );
}

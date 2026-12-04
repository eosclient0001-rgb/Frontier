//============================================================================================================================================
//                                                               INSPECTOR.JSX
//============================================================================================================================================
// 🧩 The Inspector for whatever is selected in the workspace's Outliner, ported from Alloy's layer inspector (TextureLayerInspector and
// TextureHistoryPanel) as is. Inspector tab: trail, identity (type icon, eyebrow, large name, position line),
// Visible / Unlocked chips, the section caption, then rounded blocks with a small accent bar: the editable name, a preview block
// (render, swatch, sphere or the live plant), readouts and the workspace's own sections of fields; a closing note and the footer.
// History tab: Alloy's document timeline — undo, redo, the last edit, All edits / This row, and Return to this point.
// The workspace decides the contents: Texture paint shows the selected layer, Foliage the procedural plant parameters, Physics the
// body or joint, and so on. Locked rows show their numbers read-only.

import React, { useEffect, useState } from "react";
import {
  SlidersHorizontal, History, Eye, EyeOff, LockKeyhole, LockKeyholeOpen, RotateCcw, CircleHelp, Undo2, Redo2, ArrowUpRight, MousePointerClick,
  Gauge, PenLine,
} from "lucide-react";
import { Fields, Shown } from "./Fields.jsx";
import { Thumb } from "./Outliner.jsx";
import { PlantPreview } from "./PlantPreview.jsx";
import { ChannelCards } from "./Channels.jsx";
import { FolderInspector } from "./FolderInspector.jsx";

const Clock = (Time) => new Date(Time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

function Preview({ Spec, Chosen, Read, Warm })
{
  if (!Spec || (!Spec.Plant && !Spec.Swatch && !Spec.Sphere && !(Spec.Picture && !Spec.Small))) return null;
  return (
    <section className="tp-property-block in-preview">
      <h2><i className={Warm ? "warm" : ""} />Preview <small>{Spec.Plant ? "Live · drag any growth number" : Spec.Caption || "Selection"}</small></h2>
      <div className={"in-plate" + (Spec.Plant ? " plant" : "") + (Spec.Sphere ? " sphere" : "")}>
        {Spec.Plant ? <PlantPreview Form={Spec.Plant} Read={Read} Start={Chosen.Start} /> : <Thumb Look={Spec} Read={Read} Start={Chosen.Start} Size={Spec.Sphere ? 132 : 268} />}
      </div>
    </section>
  );
}

function Timeline({ Journal, Chosen, NameOf, Undo, Redo, Restore })
{
  const [Only, AssignOnly] = useState(false);
  const [Picked, AssignPicked] = useState(null);
  const Entries = Journal.Entries;
  const Last = Entries[Journal.Cursor - 1];
  const Listed = [...Entries.map((Entry, At) => ({ ...Entry, At: At + 1 })), { At: 0, Text: "Opened the workspace", Row: "Starting numbers", Time: Journal.Opened }]
    .filter((Entry) => !Only || !Chosen || Entry.At === 0 || Entry.RowId === Chosen.Id)
    .sort((First, Second) => Second.At - First.At);
  const Target = Picked ?? Journal.Cursor;
  return (
    <>
      <div className="tp-history-scroll">
        <div className="tp-history-heading">
          <div><small>DOCUMENT TIMELINE</small><h1>History</h1></div>
          <span>{Entries.length + 1} points</span>
        </div>
        <div className="tp-history-commands" role="toolbar" aria-label="Undo and redo">
          <button type="button" disabled={!Journal.Cursor} onClick={Undo}><Undo2 size={13} /> Undo</button>
          <button type="button" disabled={Journal.Cursor >= Entries.length} onClick={Redo}><Redo2 size={13} /> Redo</button>
        </div>
        <section className="tp-property-block tp-history-preview">
          <h2><i />Last edit <small>{Last ? Clock(Last.Time) : "None yet"}</small></h2>
          {Last
            ? <div className="tp-history-stroke-empty"><PenLine size={21} /><strong>{Last.Text}</strong><span>{Last.Row}</span></div>
            : <div className="tp-history-stroke-empty"><PenLine size={21} /><strong>No recorded edit</strong><span>Change any number, name, eye or lock in this workspace and it lands here.</span></div>}
        </section>
        <div className="tp-history-filter" role="group" aria-label="Filter history">
          <button type="button" aria-pressed={!Only} onClick={() => AssignOnly(false)}>All edits</button>
          <button type="button" aria-pressed={Only} onClick={() => AssignOnly(true)} disabled={!Chosen}>This row</button>
        </div>
        <div className="tp-history-timeline" role="list">
          {Listed.map((Entry) => (
            <div key={Entry.At} role="listitem" className={"tp-history-entry " + (Entry.At === Journal.Cursor ? "current " : "") + (Entry.At === Target ? " selected" : "") + (Entry.At > Journal.Cursor ? " muted" : "")}>
              <button type="button" onClick={() => AssignPicked(Entry.At)}>
                <span className="tp-history-entry-icon"><History size={14} /></span>
                <span className="tp-history-entry-label">
                  <strong>{Entry.Text}</strong>
                  <small>{Entry.Row}</small>
                  <span>{Entry.At === Journal.Cursor ? "Current · " : Entry.At > Journal.Cursor ? "Undone · " : ""}{Clock(Entry.Time)}</span>
                </span>
                <b>{String(Entry.At).padStart(2, "0")}</b>
              </button>
            </div>
          ))}
        </div>
      </div>
      <footer className="tp-history-footer">
        <small>Session history · {Entries.length} of 80 undo steps</small>
        <button type="button" disabled={Target === Journal.Cursor} onClick={() => { Restore(Target); AssignPicked(null); }}><ArrowUpRight size={12} /> Return to this point</button>
      </footer>
    </>
  );
}

export function Inspector({ Workspace, Dock, Ctx, Chosen, Rows, Read, Write, Reset, NameOf, Hidden, ToggleHidden, Locked, ToggleLocked, Journal, Undo, Redo, Restore, Width, AssignWidth, Select = null })
{
  const [Tab, AssignTab] = useState("inspector");
  const Type = Chosen ? Dock.Types[Chosen.Type] || { Label: Chosen.Type, Sections: [] } : null;
  const Sections = Type ? (Type.SectionsOf ? Type.SectionsOf(Chosen, Ctx) : Type.Sections) : [];
  // A folder or a Scene collection is inspected as a manifest (the Project Zero editor's folder inspector), not as loose fields.
  const Manifest = Chosen && (Chosen.Folder || Chosen.Type === "Collection");
  const Members = Manifest
    ? (Dock.Members?.(Chosen, Rows, Ctx) ?? (() => { const At = Rows.indexOf(Chosen), Out = []; for (let Next = At + 1; Next < Rows.length && !Rows[Next].Folder && Rows[Next].Depth > 0; Next++) Out.push({ Row: Rows[Next], Depth: 1 }); return Out; })())
    : [];
  const Labels = Object.fromEntries(Sections.flatMap((Section) => Section.Fields.map((Field) => [Field.Key, Field])));
  const Keep = (Key, Next) =>
  {
    const Field = Labels[Key];
    const Text = Key === "name" ? `Renamed to ${Next}` : `${Field?.Label || Key} → ${Field?.Type === "Slider" ? Shown(Field, Next) : Field?.Type === "Switch" ? (Next ? "on" : "off") : String(Next)}`;
    Write(Key, Next, Text);
  };
  const Spec = Chosen && Type.Hero ? Type.Hero(Chosen, Read) : null;
  const Tallies = Chosen && Type.Tallies ? Type.Tallies(Chosen, Read) : [];
  const Leaves = Rows.filter((Each) => !Each.Folder);
  const Off = Chosen && !!Hidden[Chosen.Id];
  const Shut = Chosen && !!Locked[Chosen.Id];
  const Name = Chosen ? NameOf(Chosen) : "";
  const [Typed, AssignTyped] = useState(null);
  useEffect(() => { AssignTyped(null); }, [Chosen?.Id]);
  const Resize = (Event) =>
  {
    Event.preventDefault();
    const Bar = Event.currentTarget, From = Event.clientX, Start = Width;
    Bar.setPointerCapture(Event.pointerId);
    const Follow = (Next) => AssignWidth(Math.max(280, Math.min(420, Start - (Next.clientX - From))));
    const Stop = () => { Bar.removeEventListener("pointermove", Follow); Bar.removeEventListener("pointerup", Stop); Bar.removeEventListener("lostpointercapture", Stop); };
    Bar.addEventListener("pointermove", Follow);
    Bar.addEventListener("pointerup", Stop);
    Bar.addEventListener("lostpointercapture", Stop);
  };
  const WorkspaceSymbol = Workspace.Symbol;
  let Tick = 0;
  const Accent = () => (Tick++ % 2 ? "warm" : "");
  return (
    <aside className="tp-dock tp-inspector-dock" aria-label="Inspector">
      <div className="tp-tab-strip tp-inspector-tabs" role="tablist">
        <button type="button" className={"tp-document-tab " + (Tab === "inspector" ? "active" : "")} role="tab" aria-selected={Tab === "inspector"} onClick={() => AssignTab("inspector")}><SlidersHorizontal size={12} /><span>Inspector</span></button>
        <button type="button" className={"tp-document-tab " + (Tab === "history" ? "active" : "")} role="tab" aria-selected={Tab === "history"} onClick={() => AssignTab("history")}><History size={12} /><span>History</span></button>
      </div>
      <div className="tp-inspector-content" role="tabpanel" hidden={Tab !== "inspector"}>
        {!Chosen ? (
          <div className="tp-inspector-scroll">
            <section className="tp-property-block tp-history-preview in-nothing">
              <h2><i />Nothing selected <small>{Workspace.Label}</small></h2>
              <div className="tp-history-stroke-empty"><MousePointerClick size={21} /><strong>Pick a row</strong><span>Choose something in the {Dock.Title} list to inspect it.</span></div>
            </section>
          </div>
        ) : (
          <div className="tp-inspector-scroll" key={Chosen.Id}>
            <div className="tp-inspector-trail"><WorkspaceSymbol size={11} /><span>{Ctx.Selection && Workspace.Key !== "Scene" ? Ctx.Selection.Name : Workspace.Label}</span><span>/</span><span>{Type.Label}</span></div>
            <div className="tp-inspector-identity">
              <div className="tp-identity-icon"><Thumb Look={Spec?.Small || Spec?.Picture ? { ...Chosen, Picture: Spec.Picture || Chosen.Picture } : Chosen} Read={Read} Start={Chosen.Start} Size={42} /></div>
              <div>
                <small>{Type.Label.toUpperCase()}</small>
                <h1>{Name}</h1>
                <p>{Dock.Reorder ? `Position ${Leaves.indexOf(Chosen) + 1} of ${Leaves.length} · top to bottom` : Chosen.Meta}</p>
              </div>
            </div>
            <div className="tp-inspector-status">
              {!Chosen.Folder && <button type="button" className="tp-visibility-chip " onClick={() => ToggleHidden(Chosen.Id)}>{Off ? <EyeOff size={12} /> : <Eye size={12} />} {Off ? "Hidden" : "Visible"}</button>}
              {!Chosen.Folder && <button type="button" className="tp-lock-chip" onClick={() => ToggleLocked(Chosen.Id)}>{Shut ? <LockKeyhole size={12} /> : <LockKeyholeOpen size={12} />} {Shut ? "Locked" : "Unlocked"}</button>}
              <button type="button" className="tp-lock-chip in-reset" onClick={Reset} disabled={Shut} title="Back to the starting numbers"><RotateCcw size={12} /> Reset</button>
            </div>
            <div className="tp-section-label"><span>{Type.Label.toUpperCase()} PROPERTIES</span><small>{Workspace.Label}</small></div>
            <section className="tp-property-block">
              <h2><i className={Accent()} />Identity <small>{Chosen.Meta}</small></h2>
              <label className="tp-name-field">
                <span>Name</span>
                <input aria-label="Name" maxLength={80} value={Typed ?? Name} disabled={Shut}
                  onChange={(Event) => AssignTyped(Event.target.value)}
                  onBlur={() => { if (Typed !== null && Typed.trim() && Typed.trim() !== Name) Keep("name", Typed.trim()); AssignTyped(null); }}
                  onKeyDown={(Event) => { if (Event.key === "Enter") Event.currentTarget.blur(); if (Event.key === "Escape") { AssignTyped(null); Event.currentTarget.blur(); } }} />
              </label>
              {Shut && <p className="tp-block-note">Locked in the {Dock.Title} list. Unlock it to change its numbers.</p>}
            </section>
            {Manifest ? (
              <FolderInspector Chosen={Chosen} Name={Name} Members={Members} Hidden={Hidden} ToggleHidden={ToggleHidden} Select={Select || (() => {})} Read={Read} Write={Keep} Locked={Shut} />
            ) : (
              <>
            <Preview Spec={Spec} Chosen={Chosen} Read={Read} Warm={Accent() === "warm"} />
            {Tallies.length > 0 && (
              <section className="tp-property-block">
                <h2><i className={Accent()} />Readouts <small>Live</small></h2>
                <div className="in-readouts">
                  {Tallies.map((Tally) => (
                    <div key={Tally.Label} className="bk-geometry-stat">
                      <Gauge size={22} />
                      <div><strong>{Tally.Text}{Tally.Unit ? " " + Tally.Unit : ""}</strong><small>{Tally.Label.toLowerCase()}</small></div>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {Sections.map((Section) => (
              <section key={Section.Label} className="tp-property-block">
                <h2><i className={Accent()} />{Section.Label} <small>{Section.Note || `${Section.Fields.length} setting${Section.Fields.length === 1 ? "" : "s"}`}</small></h2>
                {Section.Fields.some((Field) => Field.Type === "Channels")
                  ? <ChannelCards Read={Read} Write={Keep} Locked={Shut} />
                  : <Fields List={Section.Fields} Read={Read} Write={Keep} Locked={Shut} />}
              </section>
            ))}
            <div className="tp-closing-note"><CircleHelp size={13} /><p>{Workspace.Note}. Right-click the viewport for the active tool's own settings; every change here is kept per workspace and listed under History.</p></div>
              </>
            )}
          </div>
        )}
        <footer className="tp-inspector-footer"><span><span className="tp-little-dot" /> {Type ? Type.Label : Workspace.Label}</span><small>{!Chosen ? "Idle" : Shut ? "Locked" : "Editable"}</small></footer>
      </div>
      <div className="tp-inspector-content" role="tabpanel" hidden={Tab !== "history"}>
        {Tab === "history" && <Timeline Journal={Journal} Chosen={Chosen} NameOf={NameOf} Undo={Undo} Redo={Redo} Restore={Restore} />}
      </div>
      <div className="tp-dock-divider" role="separator" aria-label="Resize inspector" aria-orientation="vertical" tabIndex={0} onPointerDown={Resize}
        onKeyDown={(Event) => { if (Event.key === "ArrowLeft") AssignWidth(Math.min(420, Width + 8)); if (Event.key === "ArrowRight") AssignWidth(Math.max(280, Width - 8)); }} />
    </aside>
  );
}

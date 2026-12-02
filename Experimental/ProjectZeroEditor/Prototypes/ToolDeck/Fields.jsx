//============================================================================================================================================
//                                                                FIELDS.JSX
//============================================================================================================================================
// 🧩 The controls shared by the Inspector and the right-click tool panel, in the Project Zero editor look (monochrome, one blue
// accent). A field is plain description:
//   { Type: "Slider",  Key, Label, Min, Max, Step, Unit, Start }   drag anywhere on the row, arrow keys nudge, double-click resets
//   { Type: "Switch",  Key, Label, Start, Symbol }                 tile with ON / OFF; neighbouring switches share a two-column grid
//   { Type: "Choice",  Key, Label, Options, Start }                segmented control
//   { Type: "Colour",  Key, Label, Start }                         swatch with the hex code; opens the browser colour picker
//   { Type: "Readout", Label, Text }                               read-only line; Text may be a function of Read
// Read(Key, Start) and Write(Key, Next) keep the numbers outside, so each workspace, row and tool remembers its own.

import React, { useRef } from "react";
import { Check, Minus } from "lucide-react";
import "./Fields.css";

const Decimals = (Step = 1) => (Step >= 1 ? 0 : Math.min(3, String(Step).split(".")[1]?.length || 2));
const Tight = ["%", "°", "×"];
export const Shown = (Field, Number_) => Number_.toFixed(Decimals(Field.Step)) + (Field.Unit ? (Tight.includes(Field.Unit) ? "" : " ") + Field.Unit : "");

function SliderField({ Field, Current, Write, Compact })
{
  const Track = useRef(null);
  const Span = Field.Max - Field.Min;
  const Step = Field.Step || 1;
  const Clamp = (Next) => Math.min(Field.Max, Math.max(Field.Min, Math.round(Next / Step) * Step));
  const Place = (Event) =>
  {
    const Rect = Track.current.getBoundingClientRect();
    Write(Field.Key, Clamp(Field.Min + ((Event.clientX - Rect.left) / Rect.width) * Span));
  };
  const Share = Math.max(0, Math.min(1, (Current - Field.Min) / Span));
  return (
    <div
      ref={Track}
      className={"fd-slider" + (Compact ? " compact" : "")}
      role="slider"
      tabIndex={0}
      aria-label={Field.Label}
      aria-valuemin={Field.Min}
      aria-valuemax={Field.Max}
      aria-valuenow={Current}
      aria-valuetext={Shown(Field, Current)}
      title="Drag to change · double-click to reset"
      onPointerDown={(Event) => { if (Event.button !== 0) return; Event.currentTarget.setPointerCapture(Event.pointerId); Place(Event); }}
      onPointerMove={(Event) => { if (Event.currentTarget.hasPointerCapture(Event.pointerId)) Place(Event); }}
      onDoubleClick={() => Write(Field.Key, Field.Start)}
      onKeyDown={(Event) =>
      {
        const Nudge = (Event.shiftKey ? 10 : 1) * Step;
        if (Event.key === "ArrowRight" || Event.key === "ArrowUp") { Event.preventDefault(); Write(Field.Key, Clamp(Current + Nudge)); }
        if (Event.key === "ArrowLeft" || Event.key === "ArrowDown") { Event.preventDefault(); Write(Field.Key, Clamp(Current - Nudge)); }
      }}
    >
      <span className="fd-slider-label">{Field.Label}</span>
      <span className="fd-slider-number">{Shown(Field, Current)}</span>
      <i className="fd-slider-track"><b style={{ width: Share * 100 + "%" }} /></i>
    </div>
  );
}

function SwitchTile({ Field, Current, Write })
{
  const Symbol = Field.Symbol;
  return (
    <button type="button" className={"fd-switch" + (Current ? " on" : "")} aria-pressed={!!Current} onClick={() => Write(Field.Key, !Current)}>
      <span className="fd-switch-icon">{Symbol ? <Symbol size={15} strokeWidth={1.7} /> : Current ? <Check size={14} /> : <Minus size={14} />}</span>
      <strong>{Field.Label}</strong>
      <small>{Current ? "ON" : "OFF"}</small>
    </button>
  );
}

function ChoiceField({ Field, Current, Write })
{
  return (
    <div className="fd-choice">
      <span>{Field.Label}</span>
      <div role="radiogroup" aria-label={Field.Label}>
        {Field.Options.map((Option) => (
          <button key={Option} type="button" role="radio" aria-checked={Current === Option} className={Current === Option ? "on" : ""} onClick={() => Write(Field.Key, Option)}>{Option}</button>
        ))}
      </div>
    </div>
  );
}

function ColourField({ Field, Current, Write })
{
  return (
    <label className="fd-colour">
      <span>{Field.Label}</span>
      <i style={{ background: Current }} />
      <code>{Current.toUpperCase()}</code>
      <input type="color" value={Current} onChange={(Event) => Write(Field.Key, Event.target.value)} aria-label={Field.Label} />
    </label>
  );
}

// Renders a list of fields; consecutive switches are gathered into one two-column grid.
export function Fields({ List, Read, Write, Compact = false })
{
  const Runs = [];
  for (const Field of List)
  {
    const Last = Runs[Runs.length - 1];
    if (Field.Type === "Switch" && Last && Last.Switches) Last.Switches.push(Field);
    else Runs.push(Field.Type === "Switch" ? { Switches: [Field] } : { Field });
  }
  return (
    <div className={"fd-list" + (Compact ? " compact" : "")}>
      {Runs.map((Run, At) =>
      {
        if (Run.Switches)
          return (
            <div key={"switches" + At} className="fd-switches">
              {Run.Switches.map((Field) => <SwitchTile key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} />)}
            </div>
          );
        const Field = Run.Field;
        if (Field.Type === "Slider") return <SliderField key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} Compact={Compact} />;
        if (Field.Type === "Choice") return <ChoiceField key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} />;
        if (Field.Type === "Colour") return <ColourField key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} />;
        return (
          <div key={Field.Label} className="fd-readout">
            <span>{Field.Label}</span>
            <strong>{typeof Field.Text === "function" ? Field.Text(Read) : Field.Text}</strong>
          </div>
        );
      })}
    </div>
  );
}

// Short constructors used by the dock and tool lists.
export const Slide = (Key, Label, Min, Max, Start, Unit = "", Step = 1) => ({ Type: "Slider", Key, Label, Min, Max, Start, Unit, Step });
export const Flip = (Key, Label, Start = false, Symbol = null) => ({ Type: "Switch", Key, Label, Start, Symbol });
export const Pick = (Key, Label, Options, Start = Options[0]) => ({ Type: "Choice", Key, Label, Options, Start });
export const Tint = (Key, Label, Start) => ({ Type: "Colour", Key, Label, Start });
export const Line = (Label, Text) => ({ Type: "Readout", Label, Text });

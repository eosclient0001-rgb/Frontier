//============================================================================================================================================
//                                                                FIELDS.JSX
//============================================================================================================================================
// 🧩 The controls shared by the Inspector and the right-click tool panel, ported from the Alloy inspector markup
// (TextureLayerInspector) as is, so AlloyDocks.css styles them exactly like the layer inspector there. A field is plain description:
//   { Type: "Slider",  Key, Label, Min, Max, Step, Unit, Start }   Alloy slider: label, typed number with unit, range bar; double-click resets
//   { Type: "Switch",  Key, Label, Start, Symbol }                 Alloy check row (the bake dock's target list); neighbours share one list
//   { Type: "Choice",  Key, Label, Options, Start }                up to three options: Alloy segmented switch · more: Alloy select row
//   { Type: "Colour",  Key, Label, Start }                         Alloy colour control: swatch (browser picker), hex input
//   { Type: "Readout", Label, Text }                               read-only Alloy field row; Text may be a function of Read
// Read(Key, Start) and Write(Key, Next) keep the numbers outside, so each workspace, row and tool remembers its own.
// Locked (from the Outliner's lock) makes every control read-only, as Alloy does for locked layers.

import React, { useEffect, useState } from "react";
import { Pipette } from "lucide-react";

const Decimals = (Step = 1) => (Step >= 1 ? 0 : Math.min(3, String(Step).split(".")[1]?.length || 2));
const Tight = ["%", "°", "×"];
export const Shown = (Field, Number_) => Number_.toFixed(Decimals(Field.Step)) + (Field.Unit ? (Tight.includes(Field.Unit) ? "" : " ") + Field.Unit : "");

function SliderField({ Field, Current, Write, Locked })
{
  const Step = Field.Step || 1;
  const Clamp = (Next) => Math.min(Field.Max, Math.max(Field.Min, Math.round(Next / Step) * Step));
  const Rounded = Number(Current.toFixed(Decimals(Step)));
  const [Typed, AssignTyped] = useState(String(Rounded));
  useEffect(() => { AssignTyped(String(Rounded)); }, [Rounded]);
  const Progress = Math.max(0, Math.min(100, ((Current - Field.Min) / (Field.Max - Field.Min)) * 100));
  return (
    <div className="slider-field" title="Double-click the bar to reset">
      <div className="field-label">
        <label>{Field.Label}</label>
        <div className="slider-number">
          <input aria-label={Field.Label + " number"} type="number" min={Field.Min} max={Field.Max} step={Step} value={Typed} disabled={Locked}
            onChange={(Event) => { AssignTyped(Event.target.value); const Next = parseFloat(Event.target.value); if (Number.isFinite(Next)) Write(Field.Key, Clamp(Next)); }}
            onBlur={() => AssignTyped(String(Rounded))} />
          {Field.Unit && <span>{Field.Unit}</span>}
        </div>
      </div>
      <input aria-label={Field.Label} className="range-input" type="range" min={Field.Min} max={Field.Max} step={Step} value={Current} disabled={Locked}
        style={{ "--progress": Progress + "%" }} onChange={(Event) => Write(Field.Key, Clamp(parseFloat(Event.target.value)))} onDoubleClick={() => Write(Field.Key, Field.Start)} />
    </div>
  );
}

function SwitchList({ List, Read, Write, Locked })
{
  return (
    <div className="bk-target-list">
      {List.map((Field) =>
      {
        const Current = !!Read(Field.Key, Field.Start);
        return (
          <label key={Field.Key}>
            <input type="checkbox" checked={Current} disabled={Locked} onChange={() => Write(Field.Key, !Current)} aria-label={Field.Label} />
            <span>{Field.Label}</span>
            <small>{Current ? "On" : "Off"}</small>
          </label>
        );
      })}
    </div>
  );
}

function ChoiceField({ Field, Current, Write, Locked })
{
  if (Field.Options.length <= 3)
    return (
      <div className="fd-choice">
        <div className="field-label"><label>{Field.Label}</label></div>
        <div className="bk-mode-switch" role="group" aria-label={Field.Label}>
          {Field.Options.map((Option) => (
            <button key={Option} type="button" aria-pressed={Current === Option} disabled={Locked} onClick={() => Write(Field.Key, Option)}>{Option}</button>
          ))}
        </div>
      </div>
    );
  return (
    <label className="tp-field-row">
      <span>{Field.Label}</span>
      <select aria-label={Field.Label} value={Current} disabled={Locked} onChange={(Event) => Write(Field.Key, Event.target.value)}>
        {Field.Options.map((Option) => <option key={Option} value={Option}>{Option}</option>)}
      </select>
    </label>
  );
}

function ColourField({ Field, Current, Write, Locked })
{
  const [Typed, AssignTyped] = useState(Current.toUpperCase());
  useEffect(() => { AssignTyped(Current.toUpperCase()); }, [Current]);
  return (
    <div className="color-control">
      <div className="field-label"><label>{Field.Label}</label><span className="muted-label">sRGB</span></div>
      <div className="color-field">
        <label className="tint-swatch" style={{ background: Current }}>
          <input type="color" value={Current} disabled={Locked} onChange={(Event) => Write(Field.Key, Event.target.value)} aria-label={Field.Label + " picker"} />
        </label>
        <input aria-label={Field.Label + " hex"} maxLength={7} value={Typed} disabled={Locked}
          onChange={(Event) => { const Next = Event.target.value; AssignTyped(Next.toUpperCase()); if (/^#[0-9a-f]{6}$/i.test(Next)) Write(Field.Key, Next.toLowerCase()); }}
          onBlur={() => AssignTyped(Current.toUpperCase())} />
        <Pipette size={13} />
      </div>
    </div>
  );
}

// Renders a list of fields; consecutive switches are gathered into one Alloy check list. Sliders sit in Alloy's shared-controls wrapper.
export function Fields({ List, Read, Write, Locked = false })
{
  const Runs = [];
  for (const Field of List)
  {
    const Last = Runs[Runs.length - 1];
    if (Field.Type === "Switch" && Last && Last.Switches) Last.Switches.push(Field);
    else if (Field.Type === "Slider" && Last && Last.Sliders) Last.Sliders.push(Field);
    else Runs.push(Field.Type === "Switch" ? { Switches: [Field] } : Field.Type === "Slider" ? { Sliders: [Field] } : { Field });
  }
  return (
    <div className={"fd-list" + (Locked ? " fd-locked" : "")}>
      {Runs.map((Run, At) =>
      {
        if (Run.Switches) return <SwitchList key={"switches" + At} List={Run.Switches} Read={Read} Write={Write} Locked={Locked} />;
        if (Run.Sliders)
          return (
            <div key={"sliders" + At} className="tp-shared-controls">
              {Run.Sliders.map((Field) => <SliderField key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} Locked={Locked} />)}
            </div>
          );
        const Field = Run.Field;
        if (Field.Type === "Choice") return <ChoiceField key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} Locked={Locked} />;
        if (Field.Type === "Colour") return <ColourField key={Field.Key} Field={Field} Current={Read(Field.Key, Field.Start)} Write={Write} Locked={Locked} />;
        return (
          <label key={Field.Label} className="tp-field-row fd-readout">
            <span>{Field.Label}</span>
            <output>{typeof Field.Text === "function" ? Field.Text(Read) : Field.Text}</output>
          </label>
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

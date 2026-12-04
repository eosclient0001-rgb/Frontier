//============================================================================================================================================
//                                                               CHANNELS.JSX
//============================================================================================================================================
// 🧩 The channel cards, copied from the texture studio's texture paint inspector (ChannelPropertyPanel): a "Channel targets" block
// holds ONE CARD PER CHANNEL — Colour, Roughness, Metallic, Height — each with its own properties: an enable switch and a value
// preview in the header, the source switch (Value · Texture · Generator), then the source's own editor (colour control / scalar
// slider, a texture drop tile with tiling, or a generator seed) plus Strength and, for scalar channels, Invert.
// Everything reads and writes through the row's Read/Write, so every value lands in History and Reset, and a locked layer's cards are
// read-only. Field constructor: Cards() → { Type: "Channels" } — used as the only field of a "Channel targets" section.

import React from "react";
import { Droplets, Activity, Gem, Mountain, Image, Sparkles, Circle, Upload } from "lucide-react";
import { Shown } from "./Fields.jsx";

export const ChannelList = [
  { Key: "chColour", Label: "Colour", Symbol: Droplets, Kind: "colour", Start: "#d9d9d9", Note: "Albedo", On: true },
  { Key: "chRoughness", Label: "Roughness", Symbol: Activity, Kind: "scalar", Start: 50, Unit: "%", Note: "Micro-surface", On: true },
  { Key: "chMetallic", Label: "Metallic", Symbol: Gem, Kind: "scalar", Start: 0, Unit: "%", Note: "Metal mask" },
  { Key: "chHeight", Label: "Height", Symbol: Mountain, Kind: "scalar", Start: 50, Unit: "%", Note: "Bump depth" },
];

const Sources = [["Value", Circle], ["Texture", Image], ["Generator", Sparkles]];

// One channel's card. `Enabled` is the channel's own switch; the body only shows while the channel is on.
function ChannelCard({ Channel, Read, Write, Locked })
{
  const Enabled = !!Read(Channel.Key, !!Channel.On);
  const Source = Read(Channel.Key + "Src", "Value");
  const Value = Read(Channel.Key + "Val", Channel.Start);
  const Strength = Read(Channel.Key + "Str", 100);
  const Tiling = Read(Channel.Key + "Til", 1);
  const Seed = Read(Channel.Key + "Seed", 7);
  const Inverted = !!Read(Channel.Key + "Inv", false);
  const Symbol = Channel.Symbol;
  return (
    <section className={"ch-card" + (Enabled ? "" : " off")} aria-label={Channel.Label + " channel"}>
      <header className="ch-head">
        <label className="ch-switch" title={Enabled ? "Disable the channel" : "Enable the channel"}>
          <input type="checkbox" role="switch" checked={Enabled} disabled={Locked} onChange={() => Write(Channel.Key, !Enabled, Channel.Label + " channel " + (!Enabled ? "on" : "off"))} aria-label={Channel.Label + " enabled"} />
        </label>
        <span className="ch-icon"><Symbol size={14} strokeWidth={1.7} /></span>
        <span className="ch-name"><strong>{Channel.Label}</strong><small>{Channel.Note}</small></span>
        <span className="ch-preview" aria-label={Channel.Label + " value"}>
          {Channel.Kind === "colour" ? <i style={{ background: Value }} /> : <b>{Math.round(Value)}{Channel.Unit}</b>}
        </span>
      </header>
      {Enabled && (
        <div className="ch-body">
          <div className="ch-sources" role="group" aria-label={Channel.Label + " source"}>
            {Sources.map(([Mode, Icon]) => (
              <button key={Mode} type="button" aria-pressed={Source === Mode} disabled={Locked} title={Mode === "Texture" ? "Texture source" : Mode === "Generator" ? "Procedural generator" : "Constant value"} onClick={() => Write(Channel.Key + "Src", Mode, Channel.Label + " source → " + Mode.toLowerCase())}>
                <Icon size={11} />{Mode}
              </button>
            ))}
          </div>
          {Source === "Value" && Channel.Kind === "colour" && (
            <div className="color-control">
              <div className="field-label"><label>Colour</label><span className="muted-label">sRGB</span></div>
              <div className="color-field">
                <label className="tint-swatch" style={{ background: Value }}>
                  <input type="color" value={Value} disabled={Locked} onChange={(Event) => Write(Channel.Key + "Val", Event.target.value, Channel.Label + " → " + Event.target.value)} aria-label={Channel.Label + " picker"} />
                </label>
                <input aria-label={Channel.Label + " hex"} maxLength={7} value={String(Value).toUpperCase()} disabled={Locked}
                  onChange={(Event) => { if (/^#[0-9a-f]{6}$/i.test(Event.target.value)) Write(Channel.Key + "Val", Event.target.value.toLowerCase(), Channel.Label + " → " + Event.target.value); }} />
              </div>
            </div>
          )}
          {Source === "Value" && Channel.Kind === "scalar" && (
            <div className="slider-field">
              <div className="field-label"><label>{Channel.Label} value</label>
                <div className="slider-number"><input type="number" min={0} max={100} value={Math.round(Value)} disabled={Locked} aria-label={Channel.Label + " value number"} onChange={(Event) => { const Next = parseFloat(Event.target.value); if (Number.isFinite(Next)) Write(Channel.Key + "Val", Math.min(100, Math.max(0, Next)), Channel.Label + " value → " + Next); }} /><span>{Channel.Unit}</span></div>
              </div>
              <input className="range-input" type="range" min={0} max={100} value={Value} disabled={Locked} style={{ "--progress": Value + "%" }} aria-label={Channel.Label + " value"} onChange={(Event) => Write(Channel.Key + "Val", +Event.target.value, Channel.Label + " value → " + Event.target.value + Channel.Unit)} />
            </div>
          )}
          {Source === "Texture" && (
            <>
              <div className="ch-drop" role="button" tabIndex={Locked ? -1 : 0} aria-label={Channel.Label + " texture · drop or click to import"} title="Not part of this prototype">
                <Upload size={14} /><span>Drop a texture<small>PNG · JPEG · WebP</small></span>
              </div>
              <div className="slider-field">
                <div className="field-label"><label>Tiling</label>
                  <div className="slider-number"><input type="number" min={0.1} max={16} step={0.1} value={Tiling} disabled={Locked} aria-label={Channel.Label + " tiling number"} onChange={(Event) => { const Next = parseFloat(Event.target.value); if (Number.isFinite(Next)) Write(Channel.Key + "Til", Math.min(16, Math.max(0.1, Next)), Channel.Label + " tiling → " + Next + "×"); }} /><span>×</span></div>
                </div>
                <input className="range-input" type="range" min={0.1} max={16} step={0.1} value={Tiling} disabled={Locked} style={{ "--progress": ((Tiling - 0.1) / 15.9) * 100 + "%" }} aria-label={Channel.Label + " tiling"} onChange={(Event) => Write(Channel.Key + "Til", +Event.target.value, Channel.Label + " tiling → " + Event.target.value + "×")} />
              </div>
            </>
          )}
          {Source === "Generator" && (
            <>
              <p className="ch-note">Procedural {Channel.Label.toLowerCase()} from the piece's shape — curvature, cavity and edge wear drive it.</p>
              <div className="slider-field">
                <div className="field-label"><label>Seed</label>
                  <div className="slider-number"><input type="number" min={0} max={999} value={Seed} disabled={Locked} aria-label={Channel.Label + " seed number"} onChange={(Event) => { const Next = parseInt(Event.target.value, 10); if (Number.isFinite(Next)) Write(Channel.Key + "Seed", Math.min(999, Math.max(0, Next)), Channel.Label + " seed → " + Next); }} /></div>
                </div>
                <input className="range-input" type="range" min={0} max={999} value={Seed} disabled={Locked} style={{ "--progress": (Seed / 999) * 100 + "%" }} aria-label={Channel.Label + " seed"} onChange={(Event) => Write(Channel.Key + "Seed", +Event.target.value, Channel.Label + " seed → " + Event.target.value)} />
              </div>
            </>
          )}
          <div className="slider-field">
            <div className="field-label"><label>Strength</label>
              <div className="slider-number"><input type="number" min={0} max={100} value={Strength} disabled={Locked} aria-label={Channel.Label + " strength number"} onChange={(Event) => { const Next = parseFloat(Event.target.value); if (Number.isFinite(Next)) Write(Channel.Key + "Str", Math.min(100, Math.max(0, Next)), Channel.Label + " strength → " + Next + "%"); }} /><span>%</span></div>
            </div>
            <input className="range-input" type="range" min={0} max={100} value={Strength} disabled={Locked} style={{ "--progress": Strength + "%" }} aria-label={Channel.Label + " strength"} onChange={(Event) => Write(Channel.Key + "Str", +Event.target.value, Channel.Label + " strength → " + Event.target.value + "%")} />
          </div>
          {Channel.Kind === "scalar" && (
            <div className="bk-target-list">
              <label>
                <input type="checkbox" checked={Inverted} disabled={Locked} onChange={() => Write(Channel.Key + "Inv", !Inverted, Channel.Label + " invert " + (!Inverted ? "on" : "off"))} aria-label={Channel.Label + " invert"} />
                <span>Invert {Channel.Label.toLowerCase()}</span>
                <small>{Inverted ? "On" : "Off"}</small>
              </label>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function ChannelCards({ Read, Write, Locked })
{
  const On = ChannelList.filter((Channel) => !!Read(Channel.Key, !!Channel.On)).length;
  return (
    <div className="ch-cards">
      {ChannelList.map((Channel) => <ChannelCard key={Channel.Key} Channel={Channel} Read={Read} Write={Write} Locked={Locked} />)}
      <p className="ch-note">Paint or erase enabled channels in Lit or packed UV view · {On} of {ChannelList.length} enabled.</p>
    </div>
  );
}

export const Cards = () => ({ Type: "Channels" });
export { Shown };

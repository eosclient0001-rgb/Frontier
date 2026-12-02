//============================================================================================================================================
//                                                               INSPECTOR.JSX
//============================================================================================================================================
// 🧩 The Inspector for whatever is selected in the workspace's Outliner, laid out like the Project Zero editor's: breadcrumb, name,
// one-line summary, a hero picture, tally tiles, then titled sections of fields. The workspace decides the content
// (WorkspaceDocks.js): Texture paint shows the selected layer, Foliage the procedural plant parameters with a live preview, Physics
// the body or joint, and so on. Reset puts the selection's numbers back to where they started.

import React from "react";
import { RotateCcw, MousePointerClick } from "lucide-react";
import { Fields } from "./Fields.jsx";
import { Thumb } from "./Outliner.jsx";
import { PlantPreview } from "./PlantPreview.jsx";
import "./Inspector.css";

function Hero({ Spec, Chosen, Read })
{
  if (!Spec) return null;
  if (Spec.Plant)
    return (
      <div className="in-hero plant">
        <PlantPreview Form={Spec.Plant} Read={Read} Start={Chosen.Start} />
        <span className="in-hero-caption"><strong>{Chosen.Name}</strong><small>Live preview · drag any growth number</small></span>
      </div>
    );
  return (
    <div className={"in-hero" + (Spec.Swatch ? " swatch" : "") + (Spec.Sphere ? " sphere" : "") + (Spec.Small ? " small" : "")}>
      <Thumb Look={Spec} Read={Read} Start={Chosen.Start} Size={Spec.Swatch ? 420 : Spec.Sphere ? 118 : Spec.Small ? 72 : 150} />
      {(Spec.Caption || Spec.Swatch) && <span className="in-hero-caption"><strong>{Spec.Caption || Chosen.Name}</strong></span>}
    </div>
  );
}

export function Inspector({ Workspace, Dock, Chosen, Read, Write, Reset })
{
  if (!Chosen)
    return (
      <div className="in in-empty">
        <MousePointerClick size={26} strokeWidth={1.3} />
        <strong>Nothing selected</strong>
        <small>Pick something in the {Dock.Title} list to inspect it</small>
      </div>
    );
  const Type = Dock.Types[Chosen.Type] || { Label: Chosen.Type, Sections: [] };
  const Sections = Type.SectionsOf ? Type.SectionsOf(Chosen) : Type.Sections;
  const Tallies = Type.Tallies ? Type.Tallies(Chosen, Read) : [];
  return (
    <div className="in">
      <div className="in-scroll">
        <header className="in-heading">
          <div className="in-breadcrumb"><span>Inspector / {Workspace.Label}</span><button type="button" onClick={Reset} title="Back to the starting numbers"><RotateCcw size={11} />Reset</button></div>
          <h1>{Chosen.Name}</h1>
          <p>{Type.Label}{Chosen.Meta ? " · " + Chosen.Meta : ""}</p>
        </header>
        <Hero Spec={Type.Hero ? Type.Hero(Chosen, Read) : null} Chosen={Chosen} Read={Read} />
        {Tallies.length > 0 && (
          <div className="in-tallies">
            {Tallies.map((Tally) => (
              <div key={Tally.Label} className="in-tally">
                <strong>{Tally.Text}{Tally.Unit && <em>{Tally.Unit}</em>}</strong>
                <small>{Tally.Label}</small>
              </div>
            ))}
          </div>
        )}
        {Sections.map((Section) => (
          <section key={Section.Label} className="in-section">
            <h2><span>{Section.Label}</span>{Section.Note && <small>{Section.Note}</small>}</h2>
            <Fields List={Section.Fields} Read={Read} Write={Write} />
          </section>
        ))}
      </div>
      <footer className="in-footer"><span>{Type.Label}</span><span>{Workspace.Label} workspace</span></footer>
    </div>
  );
}

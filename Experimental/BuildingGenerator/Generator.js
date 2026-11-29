//============================================================================================================================================
//                                                                GENERATOR.JS
//============================================================================================================================================
// 🧩 Entry point: resolves a document (preset, seed, per-building overrides) into buildings along one street, constructs each building
// and the street, and returns one scene group with the outliner rows and totals.

import { THREE } from "../Shared/Studio/Render.js";
import { ResolveDocument, Presets } from "./Presets.js";
import { ConstructBuilding } from "./Building.js";
import { ConstructSite } from "./Site.js";

const Traditional = new Set(["Townhouse", "BrickTenement", "ParisianApartment", "MediterraneanApartment", "CornerShop", "HighStreet", "WarehouseLoft"]);

export function ConstructDocument(Library, Document)
{
  // Signs are rebuilt with every document; drop their surfaces from the glow list.
  Library.Glowing.splice(0, Library.Glowing.length, ...Library.Glowing.filter((Surface) => !Surface.userData.Transient));
  const Resolved = ResolveDocument(Document);
  const Root = new THREE.Group();
  Root.name = "Document";
  const Parts = new globalThis.Map();
  const Buildings = [];
  let Triangles = 0, Deepest = 0;
  for (const Building of Resolved.Buildings)
  {
    const Built = ConstructBuilding(Library, Building);
    const Holder = new THREE.Group();
    Holder.name = Building.Key;
    Holder.position.x = Building.Offset;
    for (const [Part, Group] of Built.Groups)
    {
      Holder.add(Group);
      Parts.set(Part, Group);
    }
    Root.add(Holder);
    Triangles += Built.Triangles;
    Deepest = Math.max(Deepest, Built.Depth);
    Buildings.push({ ...Built, Offset: Building.Offset, Preset: Building.Preset, Seed: Building.Seed, Index: Building.Index, Number: Building.Number, Street: Building.Street, Holder });
  }
  const Heritage = Resolved.Buildings.filter((Building) => Traditional.has(Building.Preset)).length * 2 >= Resolved.Buildings.length;
  const Site = ConstructSite(Library, Resolved.Total, Deepest, Document.Seed, [], Heritage);
  const SiteHolder = new THREE.Group();
  SiteHolder.name = "Site";
  for (const [Part, Group] of Site.Groups)
  {
    SiteHolder.add(Group);
    Parts.set(Part, Group);
  }
  Root.add(SiteHolder);
  Triangles += Site.Triangles;
  Root.updateMatrixWorld(true);
  const Box = new THREE.Box3();
  for (const Holder of Root.children) if (Holder.name !== "Site") Box.expandByObject(Holder);
  const Summit = Math.max(...Buildings.map((Building) => Building.Summit));
  return { Root, Parts, Buildings, Site, Triangles, Box, Summit, Street: Resolved.Street, Total: Resolved.Total, City: !!(Presets[Document.Preset] || {}).City };
}

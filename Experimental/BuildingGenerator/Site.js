//============================================================================================================================================
//                                                                  SITE.JS
//============================================================================================================================================
// 🧩 The street in front of the lots: pavement with kerb and drop kerbs, road with markings, the far pavement, street lamps, planting in
// grilles, bollards, bins, benches, a post box, parked cars and a yard behind the buildings. Street space: x along, front line at z = 0.

import { THREE } from "../Shared/Studio/Render.js";
import { Accumulator, Within, Place } from "./Accumulator.js";
import { Stream } from "./Random.js";

const Origin = new THREE.Matrix4();
const CarColours = ["#b8bcc2", "#1d1e20", "#e9e9e6", "#7a1f1f", "#1f3a5f", "#3f4a3a", "#8a8d91", "#c9a45c", "#24402f"];

function Lamp(Acc, Part, X, Z, Style)
{
  if (Style === "Heritage")
  {
    Acc.Shape(Part, "Paint:#1d2420", new THREE.CylinderGeometry(0.16, 0.2, 0.6, 12), Within(Origin, X, 0.45, Z));
    Acc.Shape(Part, "Paint:#1d2420", new THREE.CylinderGeometry(0.06, 0.08, 3.6, 10), Within(Origin, X, 2.4, Z));
    Acc.Shape(Part, "Lamp", new THREE.CylinderGeometry(0.2, 0.13, 0.5, 6), Within(Origin, X, 4.45, Z));
    Acc.Shape(Part, "Paint:#1d2420", new THREE.ConeGeometry(0.28, 0.3, 6), Within(Origin, X, 4.85, Z));
    return;
  }
  Acc.Shape(Part, "Metal:#6d7075", new THREE.CylinderGeometry(0.06, 0.09, 7.5, 10), Within(Origin, X, 3.9, Z));
  Acc.Span(Part, "Metal:#6d7075", Origin, X - 0.04, 7.55, Z, X + 0.04, 7.62, Z + 1.4);
  Acc.Span(Part, "Metal:#4a4d52", Origin, X - 0.16, 7.45, Z + 1.1, X + 0.16, 7.6, Z + 1.75);
  Acc.Span(Part, "Lamp", Origin, X - 0.12, 7.43, Z + 1.15, X + 0.12, 7.45, Z + 1.7);
}

function Planting(Acc, Part, X, Z, Random)
{
  Acc.Span(Part, "Grating:#3a3c3f", Origin, X - 0.7, 0.151, Z - 0.7, X + 0.7, 0.17, Z + 0.7);
  const Tall = Random.Range(4.5, 7.5);
  Acc.Shape(Part, "Timber:#5d4a3a", new THREE.CylinderGeometry(0.1, 0.16, Tall * 0.55, 8), Within(Origin, X, 0.15 + Tall * 0.275, Z));
  const Leaf = "Foliage:" + Random.Pick(["#4d7a3a", "#5e8c46", "#3f6b35", "#6b8f4a"]);
  for (let Clump = 0; Clump < 5; Clump++)
  {
    const Size = Random.Range(1.0, 1.7);
    Acc.Shape(Part, Leaf, new THREE.IcosahedronGeometry(Size, 1), Within(Origin, X + Random.Range(-0.9, 0.9), 0.15 + Tall * Random.Range(0.62, 0.9), Z + Random.Range(-0.9, 0.9)));
  }
}

function Car(Acc, Part, X, Z, Turn, Random)
{
  const Colour = Random.Pick(CarColours);
  const Long = Random.Range(4.0, 4.7), Wide = 1.8, Body = Random.Range(0.62, 0.8);
  const Placement = Place(X, 0, Z, Turn);
  const Paint = "Metal:" + Colour;
  Acc.Span(Part, Paint, Placement, -Long / 2, 0.3, -Wide / 2, Long / 2, 0.3 + Body, Wide / 2);
  const Cabin = Random.Pick([[-0.9, 1.0], [-1.2, 0.9], [-0.7, 1.4]]);
  Acc.Span(Part, "GlassTint:#1d2830", Placement, Cabin[0] - 0.1, 0.3 + Body, -Wide / 2 + 0.12, Cabin[1] + 0.1, 0.3 + Body + 0.5, Wide / 2 - 0.12);
  Acc.Span(Part, Paint, Placement, Cabin[0] + 0.15, 0.3 + Body + 0.48, -Wide / 2 + 0.16, Cabin[1] - 0.15, 0.3 + Body + 0.56, Wide / 2 - 0.16);
  for (const [WX, WZ] of [[-Long / 2 + 0.75, -Wide / 2 + 0.12], [-Long / 2 + 0.75, Wide / 2 - 0.12], [Long / 2 - 0.75, -Wide / 2 + 0.12], [Long / 2 - 0.75, Wide / 2 - 0.12]])
  {
    const Wheel = Within(Placement, WX, 0.33, WZ);
    Wheel.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));
    Acc.Shape(Part, "Matte:#141414", new THREE.CylinderGeometry(0.33, 0.33, 0.24, 16), Wheel);
  }
  Acc.Span(Part, "Lamp:#fff2d0", Placement, Long / 2 - 0.01, 0.62, -Wide / 2 + 0.15, Long / 2 + 0.01, 0.72, -Wide / 2 + 0.45);
  Acc.Span(Part, "Lamp:#fff2d0", Placement, Long / 2 - 0.01, 0.62, Wide / 2 - 0.45, Long / 2 + 0.01, 0.72, Wide / 2 - 0.15);
  Acc.Span(Part, "Lamp:#ff3020", Placement, -Long / 2 - 0.01, 0.7, -Wide / 2 + 0.12, -Long / 2 + 0.01, 0.8, -Wide / 2 + 0.4);
  Acc.Span(Part, "Lamp:#ff3020", Placement, -Long / 2 - 0.01, 0.7, Wide / 2 - 0.4, -Long / 2 + 0.01, 0.8, Wide / 2 - 0.12);
}

// Entrances: [{ X, Width }] keep the kerb furniture clear of doors.
export function ConstructSite(Library, Total, Depth, Seed, Entrances, Heritage)
{
  const Acc = new Accumulator(Library, "Site");
  const Random = new Stream(Seed, "site");
  Acc.Describe("", "Street", "Pavement · road · furniture", "Street");
  const Ground = Acc.Describe("Ground", "Pavement · road", "", "Street");
  const Furniture = Acc.Describe("Furniture", "Street furniture", "", "Lamp");
  const Cars = Acc.Describe("Cars", "Parked cars", "", "Car");
  const Half = Total / 2 + 30;
  const Walk = 4.2, Road = 9.0;
  // Pavement, kerb, road, far kerb, far pavement, yard behind.
  Acc.Span(Ground, "Paving:#b9b3a8", Origin, -Half, 0, 0, Half, 0.15, Walk);
  Acc.Span(Ground, "Granite:#8f8d88", Origin, -Half, 0, Walk, Half, 0.15, Walk + 0.18);
  Acc.Span(Ground, "Asphalt:#3d3f42", Origin, -Half, -0.05, Walk + 0.18, Half, 0.0, Walk + 0.18 + Road);
  Acc.Span(Ground, "Granite:#8f8d88", Origin, -Half, 0, Walk + 0.18 + Road, Half, 0.15, Walk + 0.36 + Road);
  Acc.Span(Ground, "Paving:#b9b3a8", Origin, -Half, 0, Walk + 0.36 + Road, Half, 0.15, Walk + 0.36 + Road + 5);
  Acc.Span(Ground, "Paving:#a8a296", Origin, -Half, -0.06, -Depth - 18, Half, 0.0, 0.001);
  Acc.Span(Ground, "Matte:#5d6b46", Origin, -Half - 200, -0.12, -Depth - 220, Half + 200, -0.07, Walk + Road + 220);
  // Markings: centre dashes, parking bays on the near side, a zebra crossing.
  const Middle = Walk + 0.18 + Road / 2;
  for (let X = -Half + 1; X < Half - 3; X += 6) Acc.Span(Ground, "Marking", Origin, X, 0.001, Middle - 0.06, X + 3, 0.006, Middle + 0.06);
  for (const Z of [Walk + 0.4, Walk + Road - 0.04]) Acc.Span(Ground, "Marking", Origin, -Half, 0.001, Z - 0.05, Half, 0.006, Z + 0.05);
  const Crossing = Random.Range(-Total / 2, Total / 2) * 0.5 + Total / 2 + 6;
  for (let Stripe = 0; Stripe < Road / 0.9; Stripe++) Acc.Span(Ground, "Marking", Origin, Crossing - 1.5, 0.001, Walk + 0.4 + Stripe * 0.9, Crossing + 1.5, 0.006, Walk + 0.4 + Stripe * 0.9 + 0.5);
  // Bay lines for parking.
  const Clear = (X, Room) => !Entrances.some((Entrance) => Math.abs(Entrance.X - X) < Entrance.Width / 2 + Room);
  for (let X = -Total / 2; X < Total / 2; X += 6) Acc.Span(Ground, "Marking", Origin, X - 0.05, 0.001, Walk + 0.4, X + 0.05, 0.006, Walk + 2.4);
  // Lamps and planting alternate along the kerb; bollards, bins, benches between.
  let Index = 0;
  for (let X = -Total / 2 - 8; X < Total / 2 + 8; X += 9, Index++)
  {
    if (!Clear(X, 1.2)) continue;
    if (Index % 2 === 0) Lamp(Acc, Furniture, X, Walk - 0.5, Heritage ? "Heritage" : "Modern");
    else if (Random.Chance(0.8)) Planting(Acc, Furniture, X, Walk - 1.0, Random.Fork("planting" + Index));
  }
  for (let X = -Total / 2 + 4.5; X < Total / 2; X += 9)
  {
    if (!Clear(X, 1.5)) continue;
    const Pick = Random.Weighted({ Bench: 0.3, Bin: 0.3, Bollards: 0.25, Post: 0.15 });
    if (Pick === "Bench")
    {
      Acc.Span(Furniture, "Timber:#8a6544", Origin, X - 0.9, 0.55, Walk - 1.1, X + 0.9, 0.6, Walk - 0.7);
      Acc.Span(Furniture, "Timber:#8a6544", Origin, X - 0.9, 0.6, Walk - 0.74, X + 0.9, 1.0, Walk - 0.7);
      for (const Side of [-0.8, 0.8]) Acc.Span(Furniture, "Metal:#2a2c2e", Origin, X + Side - 0.03, 0.15, Walk - 1.1, X + Side + 0.03, 0.6, Walk - 0.7);
    }
    else if (Pick === "Bin")
    {
      Acc.Shape(Furniture, "Paint:#2a3a2c", new THREE.CylinderGeometry(0.28, 0.25, 0.95, 14), Within(Origin, X, 0.62, Walk - 0.6));
      Acc.Shape(Furniture, "Metal:#8d9094", new THREE.CylinderGeometry(0.3, 0.3, 0.06, 14), Within(Origin, X, 1.12, Walk - 0.6));
    }
    else if (Pick === "Bollards")
    {
      for (let At = -1; At <= 1; At++) Acc.Shape(Furniture, "Paint:#1d1e20", new THREE.CylinderGeometry(0.1, 0.12, 0.9, 10), Within(Origin, X + At * 1.4, 0.6, Walk - 0.35));
    }
    else
    {
      Acc.Shape(Furniture, "Paint:#b5251d", new THREE.CylinderGeometry(0.28, 0.3, 1.45, 16), Within(Origin, X, 0.87, Walk - 0.7));
      Acc.Shape(Furniture, "Paint:#1d1e20", new THREE.CylinderGeometry(0.31, 0.31, 0.08, 16), Within(Origin, X, 0.2, Walk - 0.7));
      Acc.Shape(Furniture, "Paint:#b5251d", new THREE.SphereGeometry(0.29, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), Within(Origin, X, 1.6, Walk - 0.7));
    }
  }
  // Parked cars in the bays, with gaps.
  for (let X = -Total / 2 + 3; X < Total / 2 - 2; X += 6)
  {
    if (Random.Chance(0.4)) continue;
    Car(Acc, Cars, X + Random.Range(-0.3, 0.3), Walk + 1.4, Random.Chance(0.5) ? 0 : Math.PI, Random.Fork("car" + X));
  }
  for (let X = -Total / 2 + 1; X < Total / 2 + 6; X += Random.Range(5.5, 9))
  {
    if (Random.Chance(0.55)) continue;
    Car(Acc, Cars, X, Walk + Road - 1.2, Math.PI, Random.Fork("far" + X));
  }
  const Built = Acc.Construct();
  return { Key: "Site", Row: "Site", Groups: Built.Groups, Triangles: Built.Triangles, Rows: Acc.Rows, Counts: Acc.Counts };
}

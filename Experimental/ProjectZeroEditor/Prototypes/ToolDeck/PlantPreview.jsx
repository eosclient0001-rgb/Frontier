//============================================================================================================================================
//                                                              PLANTPREVIEW.JSX
//============================================================================================================================================
// 🧩 Live procedural preview for the Foliage inspector: the plant is grown from the same numbers the inspector edits (height, branch
// levels, forks, angle, droop, leaf density and size, season, seed), so every drag reshapes it. Forms: Conical (pine), Round (broad
// crown), Bush, Grass, Fern, Flowers and Rock. Wood and stone stay grey; leaves take the season's colour.

import React, { useMemo } from "react";

const Seeded = (Seed) => () => ((Seed = (Seed * 16807) % 2147483647) - 1) / 2147483646;
const SeasonLeaf = { Spring: "#9ccc65", Summer: "#5f9e4a", Autumn: "#d0883a", Winter: "#e8eef2" };
const Width = 300, Height = 190, Ground = 176;

// Branches as line segments [x1, y1, x2, y2, thickness]; leaves as [x, y, radius].
function GrowCrown(Form, V, Random)
{
  const Branches = [], Leaves = [];
  const Tall = Math.min(1, V.height / (Form === "Bush" ? 3 : 30)) * (Form === "Bush" ? 70 : 150) + (Form === "Bush" ? 30 : 15);
  const LeafCount = (V.leaves / 100) * (Form === "Bush" ? 8 : 6);
  const LeafRadius = V.leafSize * (Form === "Bush" ? 0.55 : 0.9);
  const Droop = V.droop / 100;
  const Grow = (X, Y, Angle, Length, Thick, Level) =>
  {
    if (Branches.length > 1600) return;
    const X2 = X + Math.cos(Angle) * Length, Y2 = Y + Math.sin(Angle) * Length;
    Branches.push([X, Y, X2, Y2, Thick]);
    if (Level >= V.levels)
    {
      for (let At = 0; At < LeafCount; At++) Leaves.push([X2 + (Random() - 0.5) * LeafRadius * 3, Y2 + (Random() - 0.5) * LeafRadius * 3, LeafRadius * (0.6 + Random() * 0.6)]);
      return;
    }
    const Spread = (V.angle * Math.PI) / 180;
    for (let At = 0; At < V.forks; At++)
    {
      const Share = V.forks === 1 ? 0 : At / (V.forks - 1) - 0.5;
      const Turn = Angle + Share * Spread * 2 + (Random() - 0.5) * 0.35 + Droop * 0.5 * Math.sign(Share || Random() - 0.5);
      Grow(X2, Y2, Turn + Droop * 0.25, Length * (0.68 + Random() * 0.1), Thick * 0.66, Level + 1);
    }
    if (Form === "Round" && Level < V.levels - 1) Grow(X2, Y2, Angle + (Random() - 0.5) * 0.2, Length * 0.72, Thick * 0.7, Level + 1);
  };
  if (Form === "Conical")
  {
    // A straight trunk with tiers of drooping side branches that shorten towards the tip.
    const TrunkTop = Ground - Tall;
    Branches.push([Width / 2, Ground, Width / 2, TrunkTop, 2 + V.trunk * 6]);
    const Tiers = 6 + V.levels * 2;
    for (let Tier = 0; Tier < Tiers; Tier++)
    {
      const Along = 0.18 + (Tier / Tiers) * 0.8;
      const Y = Ground - Tall * Along;
      const Reach = (1 - Along) * Tall * 0.42 * (0.85 + Random() * 0.3) * (V.angle / 72);
      for (const Side of [-1, 1])
      {
        const Fall = 0.15 + Droop * 0.7;
        const X2 = Width / 2 + Side * Reach, Y2 = Y + Reach * Fall;
        Branches.push([Width / 2, Y, X2, Y2, 1.4]);
        const Needles = Math.max(2, Math.round(LeafCount * 1.5));
        for (let At = 0; At < Needles; At++)
        {
          const T = (At + 1) / Needles;
          Leaves.push([Width / 2 + Side * Reach * T, Y + Reach * Fall * T + (Random() - 0.5) * 4, LeafRadius * 0.7 * (1.2 - T * 0.5)]);
        }
      }
    }
    Leaves.push([Width / 2, TrunkTop, LeafRadius]);
    return { Branches, Leaves };
  }
  if (Form === "Bush")
  {
    const Stems = 3 + V.forks;
    for (let At = 0; At < Stems; At++) Grow(Width / 2 + (At - Stems / 2) * 4, Ground, -Math.PI / 2 + (At / (Stems - 1) - 0.5) * 1.3, Tall * 0.32, 2 + V.trunk * 10, 1);
    return { Branches, Leaves };
  }
  Grow(Width / 2, Ground, -Math.PI / 2, Tall * 0.36, 3 + V.trunk * 6, 1);
  return { Branches, Leaves };
}

function Stems(Form, V, Random)
{
  const Blades = [], Heads = [];
  const Tall = Math.min(1, V.height / 2) * 140 + 20;
  const Count = Form === "Fern" ? V.fronds : V.blades;
  for (let At = 0; At < Count; At++)
  {
    const Share = Count === 1 ? 0 : At / (Count - 1) - 0.5;
    const Root = Width / 2 + Share * (Form === "Grass" ? 40 : 18) + (Random() - 0.5) * 6;
    const Lean = Share * (Form === "Fern" ? 2.4 : 1.4) + (Random() - 0.5) * 0.4;
    const Bend = (V.bend / 100) * (Form === "Fern" ? 1.1 : 0.8);
    const Length = Tall * (0.6 + Random() * 0.4) * (Form === "Fern" ? 1 - Math.abs(Share) * 0.5 : 1);
    const TipX = Root + Math.sin(Lean) * Length + Math.sign(Lean || 1) * Bend * Length * 0.5;
    const TipY = Ground - Math.cos(Lean) * Length * (1 - Bend * 0.55);
    const MidX = Root + Math.sin(Lean) * Length * 0.5, MidY = Ground - Length * 0.75;
    Blades.push({ Path: `M${Root} ${Ground} Q${MidX} ${MidY} ${TipX} ${TipY}`, Root, MidX, MidY, TipX, TipY });
    if (Form === "Flowers") Heads.push([TipX, TipY]);
  }
  return { Blades, Heads };
}

function Stones(V, Random)
{
  const Shapes = [];
  const Size = Math.min(1, V.height / 6) * 70 + 18;
  for (let At = 0; At < V.count; At++)
  {
    const Scale = At === 0 ? 1 : 0.35 + Random() * 0.45;
    const R = Size * Scale * 0.6;
    const X = Width / 2 + (At === 0 ? 0 : (Random() - 0.5) * Size * 2.4);
    const Points = [];
    const Sides = 9;
    for (let Side = 0; Side < Sides; Side++)
    {
      const Turn = (Side / Sides) * Math.PI;
      const Rough = 1 - (1 - V.roundness / 100) * Random() * 0.45;
      Points.push([X + Math.cos(Math.PI + Turn) * R * 1.25 * Rough, Ground - Math.sin(Turn) * R * Rough]);
    }
    Points.push([X + R * 1.25, Ground]);
    Shapes.push({ Points, X, R, Scale });
  }
  return Shapes.sort((A, B) => A.Scale - B.Scale);
}

export function PlantPreview({ Form, Read, Start = {} })
{
  const Amount = (Key, Fallback) => Read(Key, Start[Key] ?? Fallback);
  const V = {
    height: Amount("height", 10), trunk: Amount("trunk", 0.5), levels: Math.round(Amount("levels", 4)), forks: Math.round(Amount("forks", 2)),
    angle: Amount("angle", 35), droop: Amount("droop", 15), leaves: Amount("leaves", 70), leafSize: Amount("leafSize", 5), seed: Amount("seed", 1),
    blades: Math.round(Amount("blades", 20)), fronds: Math.round(Amount("fronds", 9)), bend: Amount("bend", 40), season: Amount("season", "Summer"),
    petal: Amount("petal", "#f2f2f2"), count: Math.round(Amount("count", 4)), roundness: Amount("roundness", 70), cracks: Amount("cracks", 20), moss: Amount("moss", 30),
  };
  const Leaf = SeasonLeaf[V.season] || SeasonLeaf.Summer;
  const Drawing = useMemo(() =>
  {
    const Random = Seeded(Math.round(V.seed) * 9973 + 17);
    if (Form === "Rock") return { Rocks: Stones(V, Random), Random };
    if (Form === "Grass" || Form === "Fern" || Form === "Flowers") return { ...Stems(Form, V, Random), Random };
    return GrowCrown(Form, V, Random);
  }, [Form, JSON.stringify(V)]);
  const Bare = V.season === "Winter" && Form !== "Conical";
  // Fit the plant to the preview box (grown from the ground centre) and label its real height on a ruler beside it.
  const Fit = useMemo(() =>
  {
    let Top = Ground, Left = Width / 2, Right = Width / 2;
    const Take = (X, Y, R = 0) => { Top = Math.min(Top, Y - R); Left = Math.min(Left, X - R); Right = Math.max(Right, X + R); };
    Drawing.Branches?.forEach(([X1, Y1, X2, Y2]) => { Take(X1, Y1); Take(X2, Y2); });
    Drawing.Leaves?.forEach(([X, Y, R]) => Take(X, Y, R));
    Drawing.Blades?.forEach((Blade) => { Take(Blade.TipX, Blade.TipY, 6); Take(Blade.MidX, Blade.MidY); });
    Drawing.Rocks?.forEach((Rock) => Rock.Points.forEach(([X, Y]) => Take(X, Y)));
    const Tall = Math.max(1, Ground - Top), Wide = Math.max(1, Math.max(Right - Width / 2, Width / 2 - Left) * 2);
    const Scale = Math.min(118 / Tall, 230 / Wide, Form === "Rock" ? 3.2 : 2.4);
    return { Scale, Top: Ground - Tall * Scale };
  }, [Drawing, Form]);
  return (
    <svg className="pp" viewBox={`0 0 ${Width} ${Height}`} role="img" aria-label={`${Form} preview`}>
      <defs>
        <radialGradient id="ppGlow" cx="50%" cy="100%" r="70%"><stop offset="0" stopColor="#ffffff" stopOpacity="0.07" /><stop offset="1" stopColor="#ffffff" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width={Width} height={Height} fill="url(#ppGlow)" />
      <ellipse cx={Width / 2} cy={Ground + 2} rx="80" ry="6" fill="#000" opacity="0.45" />
      <line x1="20" x2={Width - 20} y1={Ground} y2={Ground} stroke="#2c2c2c" />
      <g className="pp-ruler">
        <line x1={Width - 34} x2={Width - 34} y1={Ground} y2={Fit.Top} stroke="#3a3a3a" />
        <line x1={Width - 38} x2={Width - 30} y1={Fit.Top} y2={Fit.Top} stroke="#3a3a3a" />
        <text x={Width - 40} y={Fit.Top + 4} textAnchor="end" fill="#8a8a8a" fontSize="9">{V.height.toFixed(1)} m</text>
      </g>
      <g transform={`translate(${Width / 2} ${Ground}) scale(${Fit.Scale}) translate(${-Width / 2} ${-Ground})`}>
      {Drawing.Branches && Drawing.Branches.map(([X1, Y1, X2, Y2, Thick], At) => <line key={At} x1={X1} y1={Y1} x2={X2} y2={Y2} stroke="#9a948c" strokeWidth={Math.max(0.6, Thick)} strokeLinecap="round" />)}
      {Drawing.Leaves && !Bare && Drawing.Leaves.map(([X, Y, R], At) => <circle key={At} cx={X} cy={Y} r={R} fill={Leaf} opacity={0.55 + ((At * 37) % 40) / 100} />)}
      {Drawing.Blades && Drawing.Blades.map((Blade, At) => (
        <g key={At}>
          <path d={Blade.Path} fill="none" stroke={Form === "Grass" ? Leaf : "#7fa36a"} strokeWidth={Form === "Fern" ? 1.6 : 1.3} strokeLinecap="round" opacity="0.9" />
          {Form === "Fern" && Array.from({ length: 12 }, (_, Step) =>
          {
            const T = (Step + 1) / 13;
            const X = (1 - T) * (1 - T) * Blade.Root + 2 * (1 - T) * T * Blade.MidX + T * T * Blade.TipX;
            const Y = (1 - T) * (1 - T) * Ground + 2 * (1 - T) * T * Blade.MidY + T * T * Blade.TipY;
            const Reach = (V.leafSize * 1.4) * (1 - T * 0.7) * (V.leaves / 80);
            return <g key={Step}><line x1={X} y1={Y} x2={X - Reach} y2={Y - Reach * 0.4} stroke={Leaf} strokeWidth="1.3" strokeLinecap="round" /><line x1={X} y1={Y} x2={X + Reach} y2={Y - Reach * 0.4} stroke={Leaf} strokeWidth="1.3" strokeLinecap="round" /></g>;
          })}
          {Form === "Grass" && V.leaves > 0 && <circle cx={Blade.TipX} cy={Blade.TipY} r="1.4" fill="#d9c27a" opacity={V.leaves / 100} />}
        </g>
      ))}
      {Drawing.Heads && Drawing.Heads.map(([X, Y], At) => (
        <g key={At} opacity={At < Math.ceil((V.leaves / 100) * Drawing.Heads.length) ? 1 : 0.15}>
          {Array.from({ length: 8 }, (_, Petal) => <ellipse key={Petal} cx={X + Math.cos((Petal / 8) * Math.PI * 2) * V.leafSize * 0.8} cy={Y + Math.sin((Petal / 8) * Math.PI * 2) * V.leafSize * 0.8} rx={V.leafSize * 0.6} ry={V.leafSize * 0.32} transform={`rotate(${(Petal / 8) * 360} ${X + Math.cos((Petal / 8) * Math.PI * 2) * V.leafSize * 0.8} ${Y + Math.sin((Petal / 8) * Math.PI * 2) * V.leafSize * 0.8})`} fill={V.petal} />)}
          <circle cx={X} cy={Y} r={V.leafSize * 0.4} fill="#e0b84a" />
        </g>
      ))}
      {Drawing.Rocks && Drawing.Rocks.map((Rock, At) =>
      {
        const Random = Seeded(At * 31 + Math.round(V.seed));
        return (
          <g key={At}>
            <polygon points={Rock.Points.map((Point) => Point.join(",")).join(" ")} fill={`hsl(30 4% ${44 + Rock.Scale * 14}%)`} stroke="#2a2a2a" strokeWidth="0.8" />
            {Array.from({ length: Math.round((V.cracks / 100) * 4) }, (_, Crack) => { const X = Rock.X + (Random() - 0.5) * Rock.R; return <path key={"c" + Crack} d={`M${X} ${Ground - Rock.R * (0.3 + Random() * 0.5)} l${(Random() - 0.5) * 8} ${Rock.R * 0.25} l${(Random() - 0.5) * 6} ${Rock.R * 0.2}`} stroke="#333" strokeWidth="0.9" fill="none" />; })}
            {V.moss > 0 && <ellipse cx={Rock.X - Rock.R * 0.1} cy={Ground - Rock.R * 0.88} rx={Rock.R * 0.9 * (V.moss / 100)} ry={Rock.R * 0.18 * (V.moss / 100) + 1} fill="#6f8f4e" opacity="0.85" />}
          </g>
        );
      })}
      </g>
    </svg>
  );
}

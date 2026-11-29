//============================================================================================================================================
//                                                                 STAIRS.JS
//============================================================================================================================================
// 🧩 Stair shafts built from real dimensions: risers near 175 mm, 280 mm goings, solid steps on an inclined waist slab, half or quarter
// landings, balusters with an inclined rail, newel posts, a wall rail, an enclosure with a door per level, and a lift beside it.
// Shaft space: x across the shaft (0 … inner width), z from the entry wall (0) to the far wall (inner length), y up from the level floor.

import { Within, Tilt } from "./Accumulator.js";

export const Going = 0.28;
export const TargetRiser = 0.175;
const Wall = 0.2;

export function StairDimensions(Style, LevelHeights)
{
  const FlightWidth = 1.15;
  const Tallest = Math.max(...LevelHeights);
  const Risers = Math.max(2, Math.round(Tallest / TargetRiser));
  if (Style === "Three-flight")
  {
    const Cross = 4, Gap = (Cross - 1) * Going;
    const First = Math.ceil((Risers - Cross) / 2);
    return { Style, FlightWidth, Gap, Width: 2 * FlightWidth + Gap, Length: 1.5 + (First - 1) * Going + FlightWidth + 0.05 };
  }
  const First = Math.ceil(Risers / 2), Gap = 0.2;
  return { Style, FlightWidth, Gap, Width: 2 * FlightWidth + Gap, Length: 1.5 + (First - 1) * Going + FlightWidth + 0.1 };
}

// One flight in its own space: x across (0 … Width), z along the run, rising Risers × Riser. The well is on the x = Width side.
function ConstructFlight(Job, Part, Placement, Width, Risers, Riser)
{
  const { Acc } = Job;
  const Run = (Risers - 1) * Going;
  for (let Step = 0; Step < Risers - 1; Step++)
  {
    const Z0 = Step * Going - (Step ? 0.025 : 0), Z1 = (Step + 1) * Going;
    Acc.Span(Part, "Terrazzo:#d9d3c7", Placement, 0, Step * Riser + Riser - 0.025, Z0, Width, (Step + 1) * Riser, Z1);
    Acc.Span(Part, "Stucco:#e4e0d8", Placement, 0, Step * Riser, Step * Going, Width, Step * Riser + Riser - 0.025, Z1);
  }
  // Waist slab under the steps, following the line through each step's front-bottom corner.
  if (Risers > 2)
  {
    const Slope = Math.atan2(Riser, Going), Thickness = 0.16;
    const Length = Math.hypot(Run, (Risers - 1) * Riser);
    const Middle = Within(Placement, Width / 2, (Run / 2) * (Riser / Going) - (Thickness / 2) * Math.cos(Slope), Run / 2 + (Thickness / 2) * Math.sin(Slope));
    Acc.Box(Part, "Stucco:#ebe8e1", Tilt(Middle, -Slope, 0), 0, 0, 0, Width, Thickness, Length);
  }
  // Balusters on the well side, one per tread, and the rail on the pitch line.
  const Rail = 0.9;
  for (let Step = 0; Step < Risers - 1; Step++)
  {
    const Z = Step * Going + Going / 2, Y = (Step + 1) * Riser, Tall = Rail + Riser / 2;
    Acc.Box(Part, "Paint:#202224", Placement, Width - 0.05, Y + Tall / 2, Z, 0.018, Tall, 0.018);
  }
  Acc.Strut(Part, "Timber:#5d4027", Placement, [Width - 0.05, Riser + Rail, 0], [Width - 0.05, Risers * Riser + Rail, Run], 0.05, 0.06);
  Acc.Strut(Part, "Metal:#9a9da1", Placement, [0.06, Riser + Rail, 0], [0.06, Risers * Riser + Rail, Run], 0.04, 0.04);
  // Newel posts at the foot and head of the flight.
  Acc.Span(Part, "Timber:#5d4027", Placement, Width - 0.09, 0, -0.04, Width - 0.01, Riser + Rail + 0.12, 0.04);
  Acc.Span(Part, "Timber:#5d4027", Placement, Width - 0.09, Risers * Riser, Run - 0.04, Width - 0.01, Risers * Riser + Rail + 0.12, Run + 0.04);
  Acc.Counts.Risers += Risers;
}

// Flight placed in shaft space by direction; Lane is the lane's span across the run.
function PlaceFlight(Shaft, Direction, Lane0, Lane1, Start, Y)
{
  switch (Direction)
  {
    case "+z": return Within(Shaft, Lane0, Y, Start, 0);
    case "-z": return Within(Shaft, Lane1, Y, Start, Math.PI);
    case "+x": return Within(Shaft, Start, Y, Lane1, Math.PI / 2);
    default: return Within(Shaft, Start, Y, Lane0, -Math.PI / 2);
  }
}

function Slab(Job, Part, Placement, X0, Z0, X1, Z1, Y)
{
  Job.Acc.Span(Part, "Stucco:#ebe8e1", Placement, X0, Y - 0.2, Z0, X1, Y - 0.02, Z1);
  Job.Acc.Span(Part, "Terrazzo:#d9d3c7", Placement, X0, Y - 0.02, Z0, X1, Y, Z1);
}

// Levels: [{ Y, Part, Height? }] from the ground up; Height only sets the enclosure of the top entry (default 2.9 m, a roof bulkhead).
export function ConstructStairShaft(Job, Shaft, Dimensions, Levels)
{
  const { Acc } = Job;
  const { FlightWidth: Fw, Gap, Width, Length } = Dimensions;
  const Readings = [];
  let Arrival = null;
  Levels.forEach((Level, At) =>
  {
    const Part = Level.Part;
    const Previous = Arrival;
    const Space = Within(Shaft, 0, Level.Y, 0, 0);
    const Next = Levels[At + 1];
    const Height = Next ? Next.Y - Level.Y : 0;
    const Risers = Next ? Math.max(2, Math.round(Height / TargetRiser)) : 0;
    const Riser = Next ? Height / Risers : 0;
    let StartA = Length - Fw - 0.1;
    if (Next)
    {
      if (Dimensions.Style === "Three-flight")
      {
        const Cross = 4, First = Math.ceil((Risers - Cross) / 2), Last = Risers - Cross - First;
        StartA = Length - Fw - (First - 1) * Going;
        ConstructFlight(Job, Part, PlaceFlight(Space, "+z", 0, Fw, StartA, 0), Fw, First, Riser);
        const QuarterA = First * Riser, QuarterB = (First + Cross) * Riser;
        Slab(Job, Part, Space, 0, Length - Fw, Fw, Length, QuarterA);
        ConstructFlight(Job, Part, PlaceFlight(Space, "+x", Length - Fw, Length, Fw, QuarterA), Fw, Cross, Riser);
        Slab(Job, Part, Space, Fw + Gap, Length - Fw, Width, Length, QuarterB);
        ConstructFlight(Job, Part, PlaceFlight(Space, "-z", Fw + Gap, Width, Length - Fw, QuarterB), Fw, Last, Riser);
        Arrival = Length - Fw - (Last - 1) * Going;
      }
      else
      {
        const First = Math.ceil(Risers / 2), Second = Risers - First;
        const Landing = Length - Fw - 0.1;
        StartA = Landing - (First - 1) * Going;
        ConstructFlight(Job, Part, PlaceFlight(Space, "+z", 0, Fw, StartA, 0), Fw, First, Riser);
        Slab(Job, Part, Space, 0, Landing, Width, Length, First * Riser);
        // Landing rail across the head of the well.
        Acc.Span(Part, "Timber:#5d4027", Space, Fw - 0.05, First * Riser + 0.9, Landing - 0.03, Fw + Gap + 0.05, First * Riser + 0.95, Landing + 0.03);
        ConstructFlight(Job, Part, PlaceFlight(Space, "-z", Fw + Gap, Width, Landing, First * Riser), Fw, Second, Riser);
        Arrival = Landing - (Second - 1) * Going;
      }
      Readings.push({ Level: At, Risers, Riser, Pitch: (Math.atan2(Riser, Going) * 180) / Math.PI });
    }
    // Floor landing: the lane that starts the next flight and the lane where the last flight arrived.
    Slab(Job, Part, Space, 0, 0, Fw + Gap, Next ? StartA : Length, 0);
    Slab(Job, Part, Space, Fw + Gap, 0, Width, Math.max(0.01, At > 0 ? Previous : StartA), 0);
    // Enclosure with a door into the landing.
    const Top = Next ? Height : Level.Height ?? 2.9;
    const Inner = "Stucco:#e6e2da";
    Acc.Span(Part, Inner, Space, -Wall, 0, Length, Width + Wall, Top, Length + Wall);
    Acc.Span(Part, Inner, Space, -Wall, 0, -Wall, 0, Top, Length);
    Acc.Span(Part, Inner, Space, Width, 0, -Wall, Width + Wall, Top, Length);
    const Door0 = 0.12, Door1 = 1.05;
    Acc.Span(Part, Inner, Space, 0, 0, -Wall, Door0, Top, 0);
    Acc.Span(Part, Inner, Space, Door1, 0, -Wall, Width, Top, 0);
    Acc.Span(Part, Inner, Space, Door0, 2.1, -Wall, Door1, Top, 0);
    Acc.Span(Part, "Paint:#6d6f72", Within(Space, Door0, 0, -0.02, -1.25), 0, 0, -0.04, Door1 - Door0, 2.08, 0);
    if (!Next)
    {
      // Roof bulkhead lid.
      Acc.Span(Part, "Concrete:#a9a69f", Space, -Wall - 0.1, Top, -Wall - 0.1, Width + Wall + 0.1, Top + 0.25, Length + Wall + 0.1);
    }
  });
  return Readings;
}

// Lift shaft beside the stair: walls, a car at a random level and a pair of brushed doors per level.
export function ConstructLift(Job, Placement, Levels, CarLevel)
{
  const { Acc } = Job;
  const Width = 1.9, Length = 2.1;
  Levels.forEach((Level, At) =>
  {
    const Space = Within(Placement, 0, Level.Y, 0, 0);
    const Height = Levels[At + 1] ? Levels[At + 1].Y - Level.Y : 3.2;
    const Inner = "Concrete:#b8b3a8";
    Acc.Span(Level.Part, Inner, Space, 0, 0, Length, Width + Wall, Height, Length + Wall);
    Acc.Span(Level.Part, Inner, Space, Width, 0, -Wall, Width + Wall, Height, Length);
    Acc.Span(Level.Part, Inner, Space, 0, 0, -Wall, 0.45, Height, 0);
    Acc.Span(Level.Part, Inner, Space, 1.45, 0, -Wall, Width, Height, 0);
    Acc.Span(Level.Part, Inner, Space, 0.45, 2.15, -Wall, 1.45, Height, 0);
    if (Levels[At + 1] || At === 0)
    {
      Acc.Span(Level.Part, "Chrome", Space, 0.45, 0, -0.06, 0.95, 2.15, -0.02);
      Acc.Span(Level.Part, "Chrome", Space, 0.95, 0, -0.06, 1.45, 2.15, -0.02);
      Acc.Span(Level.Part, "Lamp:#9fe0ff", Space, 1.5, 1.2, -0.03, 1.56, 1.32, 0.0);
    }
    if (At === CarLevel)
    {
      Acc.Span(Level.Part, "Metal:#8a8d91", Space, 0.1, 0.02, 0.1, Width - 0.1, 2.3, Length - 0.1);
      Acc.Span(Level.Part, "Lamp", Space, 0.4, 2.31, 0.4, Width - 0.4, 2.33, Length - 0.4);
    }
  });
}

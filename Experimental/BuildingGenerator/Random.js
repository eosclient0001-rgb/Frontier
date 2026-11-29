//============================================================================================================================================
//                                                                 RANDOM.JS
//============================================================================================================================================
// 🧩 Seeded streams for the Building Generator. Every decision reads from its own named stream (seed + label), so editing one property never
// reshuffles the rest of the building.

export function HashText(Text)
{
  let Hash = 2166136261 >>> 0;
  for (let At = 0; At < Text.length; At++)
  {
    Hash ^= Text.charCodeAt(At);
    Hash = Math.imul(Hash, 16777619) >>> 0;
  }
  return Hash >>> 0;
}

export class Stream
{
  constructor(Seed, Label = "")
  {
    this.Seed = (HashText(String(Seed) + "·" + Label) ^ 0x9e3779b9) >>> 0;
  }

  Next()
  {
    this.Seed = (this.Seed + 0x6d2b79f5) >>> 0;
    let T = this.Seed;
    T = Math.imul(T ^ (T >>> 15), T | 1);
    T ^= T + Math.imul(T ^ (T >>> 7), T | 61);
    return ((T ^ (T >>> 14)) >>> 0) / 4294967296;
  }

  Range(Low, High)
  {
    return Low + (High - Low) * this.Next();
  }

  Whole(Low, High)
  {
    return Math.floor(this.Range(Low, High + 1));
  }

  Chance(Probability)
  {
    return this.Next() < Probability;
  }

  Pick(Choices)
  {
    return Choices[Math.floor(this.Next() * Choices.length) % Choices.length];
  }

  // Weights is { Choice: weight }; returns a key.
  Weighted(Weights)
  {
    const Keys = Object.keys(Weights);
    const Total = Keys.reduce((Sum, Key) => Sum + Weights[Key], 0);
    let Roll = this.Next() * Total;
    for (const Key of Keys)
    {
      Roll -= Weights[Key];
      if (Roll <= 0) return Key;
    }
    return Keys[Keys.length - 1];
  }

  Fork(Label)
  {
    return new Stream(this.Seed, Label);
  }
}

// A colour nudged in lightness and hue, for brick-to-brick or door-to-door variety.
export function ShiftColour(Hex, Random, Amount = 0.06)
{
  const Number = parseInt(Hex.slice(1), 16);
  let R = (Number >> 16) & 255, G = (Number >> 8) & 255, B = Number & 255;
  const Scale = 1 + (Random.Next() * 2 - 1) * Amount;
  const Warm = (Random.Next() * 2 - 1) * Amount * 40;
  R = Math.max(0, Math.min(255, Math.round(R * Scale + Warm)));
  G = Math.max(0, Math.min(255, Math.round(G * Scale)));
  B = Math.max(0, Math.min(255, Math.round(B * Scale - Warm)));
  return "#" + ((1 << 24) | (R << 16) | (G << 8) | B).toString(16).slice(1);
}

export function MixColour(First, Second, Amount)
{
  const A = parseInt(First.slice(1), 16), B = parseInt(Second.slice(1), 16);
  const Channel = (Shift) => Math.round(((A >> Shift) & 255) * (1 - Amount) + ((B >> Shift) & 255) * Amount);
  return "#" + ((1 << 24) | (Channel(16) << 16) | (Channel(8) << 8) | Channel(0)).toString(16).slice(1);
}

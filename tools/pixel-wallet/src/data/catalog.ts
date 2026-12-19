import type { CurrencyId } from './currencies';
import type { CardDef, PurchaseRight } from './cards';

export type PriceRecipe = Partial<Record<CurrencyId, number>>;

export interface GarageCar {
  id: string;
  name: string;
  classLabel: 'Street' | 'Sport' | 'Raid' | 'Supercar' | 'Hypercar' | 'Founder';
  chassisStyle: 'drift' | 'coupe' | 'buggy' | 'super' | 'hyper' | 'monolith';
  requiredRight: PurchaseRight;
  price: PriceRecipe;
  baseColor: string;
  accentColor: string;
  stats: { speed: number; handling: number; boost: number };
  description: string;
}

export interface GarageSkin {
  id: string;
  name: string;
  rarity: 'Common' | 'Rare' | 'Epic' | 'Legendary';
  requiredRight: PurchaseRight;
  price: PriceRecipe;
  finish: 'matte' | 'gloss' | 'metallic' | 'aurora' | 'prism' | 'gold-foil' | 'carbon';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  description: string;
}

export interface MatchMode {
  id: string;
  name: string;
  subtitle: string;
  badge: string;
  /** Minimum card tierRank required to enter (0 = free basic, 2+ = dedicated servers). */
  minTierRank: number;
  /** Number of free daily match tickets that can cover a basic entry (null = paid only). */
  freeTicketsCost: number | null;
  entryCost: PriceRecipe;
  /** Base PXC server-hosting component added when scaling entries without a PXC line item. */
  baseServerPxc: number;
  winReward: PriceRecipe;
  lossReward: PriceRecipe;
  winChance: number;
  accent: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Scales match entry cost and rewards cleanly for a card's tier.
 * Higher paid tiers run on higher-tick / dedicated servers with higher price per match
 * and proportionally stronger win/loss payouts.
 */
export function computeTieredMatchTerms(
  mode: MatchMode,
  card: CardDef
): {
  entryCost: PriceRecipe;
  winReward: PriceRecipe;
  lossReward: PriceRecipe;
  priceMult: number;
  rewardMult: number;
} {
  const priceMult = card.matchPriceMultiplier;
  const rewardMult = card.matchRewardMultiplier;

  const entryCost: PriceRecipe = {};
  let hadPxc = false;
  for (const [k, rawQty] of Object.entries(mode.entryCost)) {
    if (!rawQty) continue;
    const cid = k as CurrencyId;
    if (cid === 'PXC') {
      hadPxc = true;
      entryCost.PXC = round2(rawQty * priceMult);
    } else {
      entryCost[cid] = rawQty;
    }
  }
  if (!hadPxc && priceMult > 1 && mode.baseServerPxc > 0) {
    entryCost.PXC = round2(mode.baseServerPxc * (priceMult - 1));
  }

  const scaleReward = (base: PriceRecipe): PriceRecipe => {
    const out: PriceRecipe = {};
    for (const [k, rawQty] of Object.entries(base)) {
      if (!rawQty) continue;
      const cid = k as CurrencyId;
      if (cid === 'PXC') {
        out.PXC = round2(rawQty * rewardMult);
      } else {
        out[cid] = Math.max(rawQty, Math.round(rawQty * Math.sqrt(rewardMult)));
      }
    }
    return out;
  };

  return {
    entryCost,
    winReward: scaleReward(mode.winReward),
    lossReward: scaleReward(mode.lossReward),
    priceMult,
    rewardMult,
  };
}

export const GARAGE_CARS: readonly GarageCar[] = [
  {
    id: 'car-kuro-s1',
    name: 'Kuro S1 Drift',
    classLabel: 'Street',
    chassisStyle: 'drift',
    requiredRight: 'cars-street',
    price: { PXC: 18, CPM: 3 },
    baseColor: '#25272d',
    accentColor: '#d97757',
    stats: { speed: 68, handling: 82, boost: 70 },
    description: 'Nimble street coupe built for tight canyon switchbacks and starter circuits.',
  },
  {
    id: 'car-verge-gt',
    name: 'Verge GT-R',
    classLabel: 'Sport',
    chassisStyle: 'coupe',
    requiredRight: 'cars-sport',
    price: { PXC: 24, SVM: 2, JDE: 1 },
    baseColor: '#133a2e',
    accentColor: '#22d38a',
    stats: { speed: 79, handling: 85, boost: 78 },
    description: 'Balanced twin-turbo grand tourer tuned with Jade Premier aero blades.',
  },
  {
    id: 'car-dune-nomad',
    name: 'Dune Nomad X4',
    classLabel: 'Raid',
    chassisStyle: 'buggy',
    requiredRight: 'cars-raid',
    price: { PXC: 28, JDC: 1, AMB: 2 },
    baseColor: '#3d281c',
    accentColor: '#f59e0b',
    stats: { speed: 76, handling: 90, boost: 86 },
    description: 'Long-travel desert raid buggy forged for overhanging sandstone gorges.',
  },
  {
    id: 'car-solaris-v10',
    name: 'Solaris V10',
    classLabel: 'Supercar',
    chassisStyle: 'super',
    requiredRight: 'cars-super',
    price: { PXC: 40, GDM: 1, SPH: 2 },
    baseColor: '#1b2b4a',
    accentColor: '#60a5fa',
    stats: { speed: 91, handling: 89, boost: 88 },
    description: 'Razor-edged wedge supercar pairing Sapphire cooling ducts with a Gold Mint core.',
  },
  {
    id: 'car-tungsten-gtx',
    name: 'Tungsten W-74 GT',
    classLabel: 'Hypercar',
    chassisStyle: 'hyper',
    requiredRight: 'cars-hyper',
    price: { PXC: 52, PTM: 1, JDX: 2 },
    baseColor: '#363c46',
    accentColor: '#cbd5e1',
    stats: { speed: 94, handling: 95, boost: 93 },
    description: 'Machined tungsten-alloy track wedge built for 120 Hz zero-jitter endurance circuits.',
  },
  {
    id: 'car-valkyr-rs',
    name: 'Valkyr RS-24',
    classLabel: 'Hypercar',
    chassisStyle: 'hyper',
    requiredRight: 'cars-hyper',
    price: { GDM: 2, PTM: 2, RBY: 1, PXC: 45 },
    baseColor: '#4c101b',
    accentColor: '#f43f5e',
    stats: { speed: 96, handling: 94, boost: 95 },
    description: 'Track-bred hypercar machined from Platinum Mint and Ruby-laced carbon.',
  },
  {
    id: 'car-apex-zero',
    name: 'Apex Monolith 001',
    classLabel: 'Founder',
    chassisStyle: 'monolith',
    requiredRight: 'founder-vault',
    price: { GDM: 4, OPL: 2, RBY: 1 },
    baseColor: '#0e0f12',
    accentColor: '#f8fafc',
    stats: { speed: 100, handling: 98, boost: 99 },
    description: 'Numbered Founder hypercar — mirror obsidian shell, Opal Prism halo & silver edge.',
  },
] as const;

export const GARAGE_SKINS: readonly GarageSkin[] = [
  {
    id: 'skin-obsidian-wave',
    name: 'Obsidian Wave',
    rarity: 'Common',
    requiredRight: 'skins-common',
    price: { PXC: 6, CPM: 1 },
    finish: 'matte',
    primaryColor: '#121316',
    secondaryColor: '#2c2f36',
    accentColor: '#9ca3af',
    description: 'Stealth satin-black paint cut with subtle glossy curved aero ribbons.',
  },
  {
    id: 'skin-ember-forge',
    name: 'Ember Carbon',
    rarity: 'Rare',
    requiredRight: 'skins-common',
    price: { PXC: 10, AMB: 1 },
    finish: 'carbon',
    primaryColor: '#1a1512',
    secondaryColor: '#362116',
    accentColor: '#f97316',
    description: 'Raw forged carbon illuminated by warm honey-amber brake and trim lines.',
  },
  {
    id: 'skin-jade-aurora',
    name: 'Jade Aurora',
    rarity: 'Epic',
    requiredRight: 'skins-epic',
    price: { SVM: 2, JDE: 1 },
    finish: 'aurora',
    primaryColor: '#07241c',
    secondaryColor: '#10b981',
    accentColor: '#5eead4',
    description: 'Shifting dark-emerald clearcoat echoing the Jade Premier aurora shimmer.',
  },
  {
    id: 'skin-spun-rose',
    name: 'Brushed Rose Alloy',
    rarity: 'Epic',
    requiredRight: 'skins-epic',
    price: { RSM: 2, PXC: 12 },
    finish: 'metallic',
    primaryColor: '#b9826d',
    secondaryColor: '#e6beae',
    accentColor: '#fde8df',
    description: 'Anisotropic radial-brushed rose alloy finish inspired by the Metal series.',
  },
  {
    id: 'skin-spun-titanium',
    name: 'Titanium Sunburst',
    rarity: 'Epic',
    requiredRight: 'skins-epic',
    price: { SVM: 3, PTM: 1 },
    finish: 'metallic',
    primaryColor: '#9ca3af',
    secondaryColor: '#e5e7eb',
    accentColor: '#ffffff',
    description: 'Bare CNC-spun raw titanium weave with cool mirror-chamfered highlights.',
  },
  {
    id: 'skin-royal-sapphire',
    name: 'Royal Sapphire',
    rarity: 'Epic',
    requiredRight: 'skins-epic',
    price: { SPH: 1, SVM: 2 },
    finish: 'gloss',
    primaryColor: '#0e2452',
    secondaryColor: '#2563eb',
    accentColor: '#93c5fd',
    description: 'Multi-stage translucent cobalt lacquer poured over bright silver flake.',
  },
  {
    id: 'skin-aurum-500',
    name: 'Aurum 500 Foil',
    rarity: 'Legendary',
    requiredRight: 'skins-legendary',
    price: { GDM: 1, AMB: 2, PXC: 20 },
    finish: 'gold-foil',
    primaryColor: '#c99728',
    secondaryColor: '#f5d473',
    accentColor: '#1c1917',
    description: '24K brushed gold foil assay coat accented with sacred-geometry matte black.',
  },
  {
    id: 'skin-opal-prism',
    name: 'Opal Prism Halo',
    rarity: 'Legendary',
    requiredRight: 'skins-legendary',
    price: { OPL: 1, RBY: 1 },
    finish: 'prism',
    primaryColor: '#1e1b2e',
    secondaryColor: '#67e8f9',
    accentColor: '#f0abfc',
    description: 'View-dependent thin-film iridescent chrome that bends light across the spectrum.',
  },
] as const;

export const MATCH_MODES: readonly MatchMode[] = [
  {
    id: 'match-skirmish',
    name: 'Quick Skirmish',
    subtitle: '3-lap sprint · Basic queue (scales with active card server)',
    badge: 'BASIC',
    minTierRank: 0,
    freeTicketsCost: 1,
    entryCost: { PXC: 2 },
    baseServerPxc: 2,
    winReward: { PXC: 3, CPM: 1 },
    lossReward: { PXC: 1 },
    winChance: 0.62,
    accent: '#22d38a',
  },
  {
    id: 'match-ranked',
    name: 'Ranked Circuit',
    subtitle: 'Competitive ELO · Uses card tick-rate & server tier',
    badge: 'RANKED',
    minTierRank: 0,
    freeTicketsCost: 2,
    entryCost: { PXC: 4 },
    baseServerPxc: 4,
    winReward: { PXC: 6, CPM: 2 },
    lossReward: { PXC: 2 },
    winChance: 0.52,
    accent: '#3b82f6',
  },
  {
    id: 'match-stakes',
    name: 'Pro Stakes',
    subtitle: 'Carbon+ balanced lobbies · Higher stakes & Copper/Jade pool',
    badge: 'TIER 1+',
    minTierRank: 1,
    freeTicketsCost: null,
    entryCost: { PXC: 6, CPM: 1 },
    baseServerPxc: 6,
    winReward: { PXC: 10, SVM: 1 },
    lossReward: { PXC: 2 },
    winChance: 0.48,
    accent: '#f97316',
  },
  {
    id: 'match-amber-cup',
    name: 'Jade Canyon Cup',
    subtitle: 'Dedicated 60 Hz+ 8-driver knockout · Jade Coin bounty',
    badge: 'DEDICATED',
    minTierRank: 2,
    freeTicketsCost: null,
    entryCost: { PXC: 12, AMB: 1 },
    baseServerPxc: 12,
    winReward: { PXC: 20, JDC: 1, SVM: 1 },
    lossReward: { PXC: 5, CPM: 1 },
    winChance: 0.44,
    accent: '#10e88a',
  },
  {
    id: 'match-tungsten-gp',
    name: 'Tungsten 120 Hz GP',
    subtitle: 'Dedicated 120 Hz+ zero-jitter league · Hex Jade Coin prize',
    badge: '120 HZ',
    minTierRank: 4,
    freeTicketsCost: null,
    entryCost: { PXC: 24, JDC: 1 },
    baseServerPxc: 24,
    winReward: { PXC: 36, JDX: 1, RSM: 1 },
    lossReward: { PXC: 10, SVM: 1 },
    winChance: 0.4,
    accent: '#94a3b8',
  },
  {
    id: 'match-grand-prix',
    name: 'Sovereign Grand Prix',
    subtitle: 'Premier 120–240 Hz dedicated podium · High-roller stakes',
    badge: 'SOVEREIGN',
    minTierRank: 5,
    freeTicketsCost: null,
    entryCost: { PXC: 40, PTM: 1, JDX: 1 },
    baseServerPxc: 40,
    winReward: { PXC: 60, GDM: 1, SPH: 1 },
    lossReward: { PXC: 16, SVM: 2 },
    winChance: 0.36,
    accent: '#e5b94c',
  },
] as const;

export const BASE_DAILY_FREE_MATCHES = 3;

export const DAILY_STREAK_LABELS = [
  'Day 1',
  'Day 2',
  'Day 3',
  'Day 4',
  'Day 5',
  'Day 6',
  'Day 7',
] as const;

import type { CurrencyId } from './currencies';

export type CardId =
  | 'stealth-core'
  | 'ember-pocket'
  | 'carbon-sport'
  | 'jade-premier'
  | 'spun-metal'
  | 'tungsten-pro'
  | 'aurum-vertical'
  | 'obsidian-apex';

export type CardFinishId =
  | 'stealth-matte'
  | 'ember-glass'
  | 'carbon-weave'
  | 'carbon-forge'
  | 'jade-stone'
  | 'jade-aurora'
  | 'metal-silver'
  | 'metal-gold'
  | 'metal-rose'
  | 'tungsten-brushed'
  | 'tungsten-dlc'
  | 'aurum-gold'
  | 'aurum-carbon'
  | 'apex-monolith';

export type PurchaseRight =
  | 'matches'
  | 'dedicated-servers'
  | 'standard-mints'
  | 'all-mints'
  | 'amber-jade'
  | 'all-gems'
  | 'skins-common'
  | 'skins-epic'
  | 'skins-legendary'
  | 'cars-street'
  | 'cars-sport'
  | 'cars-raid'
  | 'cars-super'
  | 'cars-hyper'
  | 'founder-vault';

export const PURCHASE_RIGHT_LABELS: Record<PurchaseRight, string> = {
  'matches': 'Match Entries',
  'dedicated-servers': 'Dedicated Servers',
  'standard-mints': 'Copper, Silver & Jade Coin',
  'all-mints': 'Rose, Platinum & Gold Mints',
  'amber-jade': 'Amber, Jade & Hex Jade',
  'all-gems': 'Sapphire, Ruby & Opal',
  'skins-common': 'Common & Rare Wraps',
  'skins-epic': 'Epic Wraps & Rims',
  'skins-legendary': 'Legendary & Prism Wraps',
  'cars-street': 'Basic Street Cars',
  'cars-sport': 'Sport Coupes',
  'cars-raid': 'Raid & Off-Road Builds',
  'cars-super': 'Supercars',
  'cars-hyper': 'Hypercars',
  'founder-vault': 'Founder Editions',
};

export const ALL_PURCHASE_RIGHTS = Object.keys(PURCHASE_RIGHT_LABELS) as readonly PurchaseRight[];

export interface CardFinishOption {
  id: CardFinishId;
  label: string;
  swatch: string;
  aura: string;
  auraSecondary: string;
}

export interface CardDef {
  id: CardId;
  name: string;
  subtitle: string;
  tierLabel: string;
  /** Progression tier rank (0 = free basic, 1..6 = higher paid tiers). */
  tierRank: number;
  orientation: 'landscape' | 'portrait';
  /** Monthly subscription price in PXC (0 = free card). */
  monthlyPxc: number;
  /** Default daily spend cap in PXC (null = unlimited). */
  defaultDailyLimitPxc: number | null;
  maxDailyLimitPxc: number;
  /** Conversion fee percentage when swapping currencies (0 = free). */
  swapFeePct: number;
  /** Extra free daily match tickets granted on top of base 3 daily matches. */
  bonusDailyMatches: number;
  /** Multiplier applied to paid match entry price — increases with higher tier & server quality. */
  matchPriceMultiplier: number;
  /** Multiplier applied to match rewards — scales higher stakes with tier. */
  matchRewardMultiplier: number;
  /** Server hosting class unlocked on this membership card. */
  serverTier: string;
  /** Whether this tier runs on dedicated servers instead of P2P / shared relay. */
  dedicatedServers: boolean;
  /** Matchmaking quality & tick-rate label. */
  matchQualityLabel: string;
  /** Concise summary of vehicle classes unlocked by this card. */
  carAccessLabel: string;
  /** Cashback percentage in PXC on Garage car & skin purchases. */
  cashbackPct: number;
  /** Monthly currency stipend granted when subscribing or renewing. */
  monthlyStipend: Partial<Record<CurrencyId, number>>;
  /** Explicit purchasing rights allowed on this card. */
  rights: readonly PurchaseRight[];
  /** Human-readable restriction note if card is limited. */
  restrictionNote: string;
  perks: readonly string[];
  last4: string;
  holderDefault: string;
  expiry: string;
  finishes: readonly CardFinishOption[];
  defaultFinish: CardFinishId;
  /** Special 3D stage prop accompanying this card when inspected. */
  stageProp: 'none' | 'pedestal' | 'monoliths' | 'sleeve-glow';
}

export const CARDS: readonly CardDef[] = [
  {
    id: 'stealth-core',
    name: 'Core Stealth',
    subtitle: 'Free Standard · Basic Access',
    tierLabel: 'TIER 0 · FREE',
    tierRank: 0,
    orientation: 'landscape',
    monthlyPxc: 0,
    defaultDailyLimitPxc: 120,
    maxDailyLimitPxc: 250,
    swapFeePct: 0.02,
    bonusDailyMatches: 0,
    matchPriceMultiplier: 1.0,
    matchRewardMultiplier: 1.0,
    serverTier: 'P2P Relay',
    dedicatedServers: false,
    matchQualityLabel: 'Basic · 30 Hz Open',
    carAccessLabel: 'Basic Street',
    cashbackPct: 0,
    monthlyStipend: {},
    rights: ['matches', 'standard-mints', 'amber-jade', 'skins-common', 'cars-street'],
    restrictionNote: 'Free tier: basic Street cars and standard P2P Relay matches only. Upgrade for Sport/Supercars & dedicated servers.',
    perks: [
      'Clean bead-blasted matte satin obsidian finish with brushed silver edge',
      '1.0× base match entry rate on P2P Relay (30 Hz) queues',
      'Includes basic Street car access & 3 free daily login matches',
      'Up to 250 PXC/day cap · 2% fixed swap fee',
    ],
    last4: '5510',
    holderDefault: 'PILOT · 01',
    expiry: '12/29',
    finishes: [
      { id: 'stealth-matte', label: 'Satin Obsidian', swatch: '#20232a', aura: 'rgba(130, 145, 175, 0.2)', auraSecondary: 'rgba(35, 38, 48, 0.2)' },
    ],
    defaultFinish: 'stealth-matte',
    stageProp: 'none',
  },
  {
    id: 'ember-pocket',
    name: 'Ember Pocket',
    subtitle: 'Free Match-Budget Sleeve Card',
    tierLabel: 'TIER 0 · MATCH ONLY',
    tierRank: 0,
    orientation: 'landscape',
    monthlyPxc: 0,
    defaultDailyLimitPxc: 60,
    maxDailyLimitPxc: 150,
    swapFeePct: 0.015,
    bonusDailyMatches: 0,
    matchPriceMultiplier: 1.0,
    matchRewardMultiplier: 1.0,
    serverTier: 'P2P Relay',
    dedicatedServers: false,
    matchQualityLabel: 'Basic · 30 Hz Open',
    carAccessLabel: 'Matches Only',
    cashbackPct: 0,
    monthlyStipend: {},
    rights: ['matches', 'amber-jade'],
    restrictionNote: 'Prepaid free budget card locked to basic P2P matches & Amber/Jade. Cannot purchase cars or higher mints.',
    perks: [
      'Smoked ember sleeve dock for disciplined session budgets',
      '1.0× base match entry rate on P2P Relay queues',
      '1-tap instant freeze & per-day allowance slider',
      '1.5% fixed swap fee on conversions',
    ],
    last4: '4784',
    holderDefault: 'CIRCUIT PASS',
    expiry: '08/29',
    finishes: [
      { id: 'ember-glass', label: 'Ember Carbon', swatch: '#f97316', aura: 'rgba(255, 118, 32, 0.3)', auraSecondary: 'rgba(255, 188, 66, 0.2)' },
    ],
    defaultFinish: 'ember-glass',
    stageProp: 'sleeve-glow',
  },
  {
    id: 'carbon-sport',
    name: 'Carbon Fiber',
    subtitle: 'Woven 2×2 Twill · Sport Tier',
    tierLabel: 'TIER 1 · CARBON',
    tierRank: 1,
    orientation: 'landscape',
    monthlyPxc: 10,
    defaultDailyLimitPxc: 280,
    maxDailyLimitPxc: 500,
    swapFeePct: 0.01,
    bonusDailyMatches: 1,
    matchPriceMultiplier: 1.25,
    matchRewardMultiplier: 1.35,
    serverTier: 'Priority Relay',
    dedicatedServers: false,
    matchQualityLabel: 'Enhanced · 45 Hz Balanced',
    carAccessLabel: 'Street + Sport',
    cashbackPct: 0.005,
    monthlyStipend: { PXC: 8, CPM: 3 },
    rights: ['matches', 'standard-mints', 'amber-jade', 'skins-common', 'skins-epic', 'cars-street', 'cars-sport'],
    restrictionNote: 'Unlocks Sport coupes, Epic wraps & Pro Stakes queues. Dedicated servers & Raid/Supercars start at Imperial Jade.',
    perks: [
      'Woven 2×2 twill carbon fiber or forged carbon clearcoat finish',
      'Unlocks Sport coupes & Priority Relay (45 Hz) balanced matchmaking',
      '1.25× price per match for enhanced queues (1.35× payout stakes)',
      'Monthly drop: 8 PXC + 3 Copper Mint · 1% swap fee',
    ],
    last4: '3108',
    holderDefault: 'CARBON MEMBER',
    expiry: '03/30',
    finishes: [
      { id: 'carbon-weave', label: '2×2 Twill', swatch: '#2b303a', aura: 'rgba(148, 163, 184, 0.26)', auraSecondary: 'rgba(51, 65, 85, 0.2)' },
      { id: 'carbon-forge', label: 'Forged Carbon', swatch: '#1b1e24', aura: 'rgba(160, 174, 192, 0.22)', auraSecondary: 'rgba(30, 34, 42, 0.2)' },
    ],
    defaultFinish: 'carbon-weave',
    stageProp: 'none',
  },
  {
    id: 'jade-premier',
    name: 'Imperial Jade',
    subtitle: 'Translucent Carved Jade · Dedicated',
    tierLabel: 'TIER 2 · JADE',
    tierRank: 2,
    orientation: 'landscape',
    monthlyPxc: 18,
    defaultDailyLimitPxc: 450,
    maxDailyLimitPxc: 850,
    swapFeePct: 0.005,
    bonusDailyMatches: 1,
    matchPriceMultiplier: 1.5,
    matchRewardMultiplier: 1.7,
    serverTier: 'Dedicated 60 Hz',
    dedicatedServers: true,
    matchQualityLabel: 'Pro · 60 Hz Strict ELO',
    carAccessLabel: 'Up to Raid',
    cashbackPct: 0.01,
    monthlyStipend: { PXC: 10, JDC: 1 },
    rights: ['matches', 'dedicated-servers', 'standard-mints', 'all-mints', 'amber-jade', 'skins-common', 'skins-epic', 'cars-street', 'cars-sport', 'cars-raid'],
    restrictionNote: 'First Dedicated Server tier. Unlocks Raid builds & all Mints. Supercars & Sapphire/Ruby/Opal require Radial Metal.',
    perks: [
      'Translucent polished imperial jade slab with veining & subsurface glow (or Aurora)',
      'Dedicated 60 Hz regional servers with strict ELO matchmaking',
      '1.5× price per match covering dedicated hosting (1.7× payout stakes)',
      'Monthly drop: 10 PXC + 1 Jade Coin · 0.5% swap fee',
    ],
    last4: '8656',
    holderDefault: 'JADE PREMIER',
    expiry: '05/30',
    finishes: [
      { id: 'jade-stone', label: 'Translucent Jade', swatch: '#14b872', aura: 'rgba(20, 184, 114, 0.34)', auraSecondary: 'rgba(16, 128, 86, 0.22)' },
      { id: 'jade-aurora', label: 'Jade Aurora', swatch: '#10e88a', aura: 'rgba(16, 232, 138, 0.34)', auraSecondary: 'rgba(20, 184, 166, 0.22)' },
    ],
    defaultFinish: 'jade-stone',
    stageProp: 'none',
  },
  {
    id: 'spun-metal',
    name: 'Radial Metal',
    subtitle: '3 Spun-Metal Finishes · Supercars',
    tierLabel: 'TIER 3 · METAL',
    tierRank: 3,
    orientation: 'landscape',
    monthlyPxc: 28,
    defaultDailyLimitPxc: 900,
    maxDailyLimitPxc: 1600,
    swapFeePct: 0,
    bonusDailyMatches: 2,
    matchPriceMultiplier: 2.0,
    matchRewardMultiplier: 2.3,
    serverTier: 'Dedicated 90 Hz',
    dedicatedServers: true,
    matchQualityLabel: 'Elite · 90 Hz Strict ELO',
    carAccessLabel: 'Up to Supercars',
    cashbackPct: 0.02,
    monthlyStipend: { PXC: 12, JDX: 1 },
    rights: ['matches', 'dedicated-servers', 'standard-mints', 'all-mints', 'amber-jade', 'all-gems', 'skins-common', 'skins-epic', 'cars-street', 'cars-sport', 'cars-raid', 'cars-super'],
    restrictionNote: 'Unlocks Supercars, Dedicated 90 Hz servers & all Gemstones. Hypercars require Tungsten Core or higher.',
    perks: [
      'Conical radial-brushed steel — switch Titanium, Solar Gold or Rose live',
      'Dedicated 90 Hz low-latency servers & Elite skill matchmaking',
      '2.0× price per match for high-tick Elite lobbies (2.3× payout stakes)',
      '0% swap fees across all 13 currencies · Monthly: 12 PXC + 1 Hex Jade Coin',
    ],
    last4: '9042',
    holderDefault: 'METAL ELITE',
    expiry: '11/30',
    finishes: [
      { id: 'metal-silver', label: 'Titanium', swatch: '#c4c9d0', aura: 'rgba(205, 214, 226, 0.28)', auraSecondary: 'rgba(120, 132, 150, 0.2)' },
      { id: 'metal-gold', label: 'Solar Gold', swatch: '#d8be6b', aura: 'rgba(226, 194, 96, 0.3)', auraSecondary: 'rgba(145, 114, 42, 0.2)' },
      { id: 'metal-rose', label: 'Rose Alloy', swatch: '#d19b86', aura: 'rgba(218, 150, 128, 0.3)', auraSecondary: 'rgba(140, 82, 72, 0.2)' },
    ],
    defaultFinish: 'metal-gold',
    stageProp: 'none',
  },
  {
    id: 'tungsten-pro',
    name: 'Tungsten Core',
    subtitle: 'Heavy Machined W-74 · 120 Hz',
    tierLabel: 'TIER 4 · TUNGSTEN',
    tierRank: 4,
    orientation: 'landscape',
    monthlyPxc: 42,
    defaultDailyLimitPxc: 1500,
    maxDailyLimitPxc: 2800,
    swapFeePct: 0,
    bonusDailyMatches: 3,
    matchPriceMultiplier: 2.5,
    matchRewardMultiplier: 2.9,
    serverTier: 'Dedicated 120 Hz',
    dedicatedServers: true,
    matchQualityLabel: 'Master · 120 Hz Zero-Jitter',
    carAccessLabel: 'Up to Hypercars',
    cashbackPct: 0.03,
    monthlyStipend: { PXC: 18, PTM: 1, JDC: 1 },
    rights: ['matches', 'dedicated-servers', 'standard-mints', 'all-mints', 'amber-jade', 'all-gems', 'skins-common', 'skins-epic', 'cars-street', 'cars-sport', 'cars-raid', 'cars-super', 'cars-hyper'],
    restrictionNote: 'Unlocks Hypercars, Dedicated 120 Hz servers & Tungsten GP. Legendary Prism wraps & Founder cars require Aurum/Apex.',
    perks: [
      'Dense CNC-brushed tungsten-carbide slab with bright laser-chamfered rails',
      'Dedicated 120 Hz zero-jitter tournament servers + Tungsten 120 Hz GP',
      '2.5× price per match for Master 120 Hz lobbies (2.9× payout stakes)',
      'Unlocks Hypercars · 0% swap fees · 3% Garage cashback',
    ],
    last4: '7418',
    holderDefault: 'TUNGSTEN · W74',
    expiry: '01/31',
    finishes: [
      { id: 'tungsten-brushed', label: 'Raw Tungsten', swatch: '#59606d', aura: 'rgba(130, 142, 162, 0.3)', auraSecondary: 'rgba(65, 72, 86, 0.2)' },
      { id: 'tungsten-dlc', label: 'DLC Gunmetal', swatch: '#353a44', aura: 'rgba(100, 112, 130, 0.28)', auraSecondary: 'rgba(42, 46, 56, 0.2)' },
    ],
    defaultFinish: 'tungsten-brushed',
    stageProp: 'none',
  },
  {
    id: 'aurum-vertical',
    name: 'Aurum Vertical',
    subtitle: 'Twin Portrait Bullion · 120 Hz Pro',
    tierLabel: 'TIER 5 · AURUM',
    tierRank: 5,
    orientation: 'portrait',
    monthlyPxc: 58,
    defaultDailyLimitPxc: 2400,
    maxDailyLimitPxc: 4500,
    swapFeePct: 0,
    bonusDailyMatches: 4,
    matchPriceMultiplier: 3.0,
    matchRewardMultiplier: 3.6,
    serverTier: 'Dedicated 120 Hz Pro',
    dedicatedServers: true,
    matchQualityLabel: 'Premier · 120 Hz + Telemetry',
    carAccessLabel: 'Full Hypercars',
    cashbackPct: 0.04,
    monthlyStipend: { PXC: 24, PTM: 1, JDX: 1 },
    rights: ['matches', 'dedicated-servers', 'standard-mints', 'all-mints', 'amber-jade', 'all-gems', 'skins-common', 'skins-epic', 'skins-legendary', 'cars-street', 'cars-sport', 'cars-raid', 'cars-super', 'cars-hyper'],
    restrictionNote: 'Full Hypercar, Legendary wrap & Sovereign GP access. Only Founder 001 exclusives require Obsidian Apex.',
    perks: [
      'Portrait 24K brushed-gold & carbon twin card pair on stone plinth',
      'Dedicated 120 Hz Pro servers with priority seating & telemetry replay',
      '3.0× price per match for Premier high-stakes lobbies (3.6× payout stakes)',
      'Monthly drop: 24 PXC + 1 Platinum Mint + 1 Hex Jade Coin · 4% cashback',
    ],
    last4: '2400',
    holderDefault: 'AURUM RESERVE',
    expiry: '03/31',
    finishes: [
      { id: 'aurum-gold', label: '24K Brushed', swatch: '#d9a42e', aura: 'rgba(235, 178, 52, 0.34)', auraSecondary: 'rgba(180, 110, 18, 0.2)' },
      { id: 'aurum-carbon', label: 'Carbon Ember', swatch: '#202024', aura: 'rgba(249, 115, 22, 0.28)', auraSecondary: 'rgba(70, 72, 82, 0.2)' },
    ],
    defaultFinish: 'aurum-gold',
    stageProp: 'pedestal',
  },
  {
    id: 'obsidian-apex',
    name: 'Obsidian Apex',
    subtitle: 'Founder Monolith · 240 Hz Private',
    tierLabel: 'TIER 6 · APEX',
    tierRank: 6,
    orientation: 'landscape',
    monthlyPxc: 88,
    defaultDailyLimitPxc: null,
    maxDailyLimitPxc: 10000,
    swapFeePct: 0,
    bonusDailyMatches: 6,
    matchPriceMultiplier: 4.0,
    matchRewardMultiplier: 4.8,
    serverTier: 'Dedicated 240 Hz',
    dedicatedServers: true,
    matchQualityLabel: 'Apex · 240 Hz Bare-Metal',
    carAccessLabel: 'All + Founder 001',
    cashbackPct: 0.06,
    monthlyStipend: { GDM: 1, SPH: 1, JDX: 1 },
    rights: ['matches', 'dedicated-servers', 'standard-mints', 'all-mints', 'amber-jade', 'all-gems', 'skins-common', 'skins-epic', 'skins-legendary', 'cars-street', 'cars-sport', 'cars-raid', 'cars-super', 'cars-hyper', 'founder-vault'],
    restrictionNote: 'Unrestricted access across every car, skin, currency, 240 Hz bare-metal dedicated server & Founder drop.',
    perks: [
      'Mirror-obsidian finish with milled silver edge & 4-petal star',
      'Private 240 Hz bare-metal dedicated servers with direct low-ping routing',
      '4.0× price per match for Apex sovereign stakes (4.8× payout stakes)',
      'Unrestricted Founder Vault · Unlimited daily spend · 6% cashback',
    ],
    last4: '0001',
    holderDefault: 'APEX FOUNDER',
    expiry: '12/32',
    finishes: [
      { id: 'apex-monolith', label: 'Monolith Obsidian', swatch: '#e5e7eb', aura: 'rgba(232, 236, 244, 0.24)', auraSecondary: 'rgba(92, 98, 114, 0.2)' },
    ],
    defaultFinish: 'apex-monolith',
    stageProp: 'monoliths',
  },
] as const;

export const CARD_MAP: Record<CardId, CardDef> = Object.fromEntries(
  CARDS.map((c) => [c.id, c])
) as Record<CardId, CardDef>;

export function getCardFinish(card: CardDef, finishId: CardFinishId): CardFinishOption {
  return card.finishes.find((f) => f.id === finishId) || card.finishes[0];
}

export function cardHasRight(cardId: CardId, right: PurchaseRight): boolean {
  return CARD_MAP[cardId].rights.includes(right);
}

export function firstCardWithRight(right: PurchaseRight): CardDef {
  return CARDS.find((c) => c.rights.includes(right)) || CARDS[CARDS.length - 1];
}

export function firstCardWithTier(minTierRank: number): CardDef {
  return CARDS.find((c) => c.tierRank >= minTierRank) || CARDS[CARDS.length - 1];
}

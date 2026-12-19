export type CurrencyId =
  | 'PXC'
  | 'CPM'
  | 'SVM'
  | 'JDC'
  | 'RSM'
  | 'JDX'
  | 'PTM'
  | 'GDM'
  | 'AMB'
  | 'JDE'
  | 'SPH'
  | 'RBY'
  | 'OPL';

export type CurrencyCategory = 'base' | 'mint' | 'gem';

export type VaultVisualForm =
  | 'square-coin'
  | 'jade-coin'
  | 'hex-jade'
  | 'hex-token'
  | 'proof-coin'
  | 'foil-bar'
  | 'gem-cushion'
  | 'gem-jade'
  | 'gem-emerald-cut'
  | 'gem-oval'
  | 'prism-coin';

export interface CurrencyDef {
  id: CurrencyId;
  name: string;
  shortName: string;
  category: CurrencyCategory;
  /** Fixed locked conversion rate in Pixel Coins (PXC). Zero volatility, zero slippage. */
  pxcRate: number;
  /** Primary display accent color (hex). */
  color: string;
  /** Secondary metallic/glow tint. */
  glow: string;
  /** Purity / grade badge shown in Vault inspector. */
  grade: string;
  /** Unit weight / carat metadata for realism. */
  spec: string;
  /** Unit form name for single piece in vault. */
  unitForm: 'coin' | 'token' | 'gem';
  /** Number of single units that bundle into 1 large Foil Bar / Ingot in the Vault (null if none). */
  barBundleSize: number | null;
  barLabel?: string;
  /** Primary 3D geometry silhouette. */
  visualForm: VaultVisualForm;
  /** Minimum card purchasing tier required to swap into or hold new units of this currency. */
  accessTier: 'open' | 'standard' | 'premier' | 'metal' | 'aurum' | 'apex';
  tagline: string;
}

export const CURRENCIES: readonly CurrencyDef[] = [
  {
    id: 'PXC',
    name: 'Pixel Coin',
    shortName: 'Pixel',
    category: 'base',
    pxcRate: 1,
    color: '#d9b563',
    glow: '#f3d487',
    grade: 'BASE ANCHOR · BRASS-AU',
    spec: '8.4 g · Square-Bore',
    unitForm: 'coin',
    barBundleSize: null,
    visualForm: 'square-coin',
    accessTier: 'open',
    tagline: 'Universal anchor coin with cast square-bore aperture and raised rim relief.',
  },
  {
    id: 'CPM',
    name: 'Copper Mint',
    shortName: 'Copper',
    category: 'mint',
    pxcRate: 2,
    color: '#c97c63',
    glow: '#e5a089',
    grade: 'CU 999 · HEX CHIP',
    spec: '12.0 g · Milled Hex',
    unitForm: 'token',
    barBundleSize: 25,
    barLabel: 'Copper Ingot',
    visualForm: 'hex-token',
    accessTier: 'standard',
    tagline: 'Chamfered hexagonal copper credit chip used for stakes, wraps & base tuning.',
  },
  {
    id: 'SVM',
    name: 'Silver Mint',
    shortName: 'Silver',
    category: 'mint',
    pxcRate: 10,
    color: '#c6cdd6',
    glow: '#eef3f9',
    grade: 'AG 999.9 · FINE',
    spec: '15.5 g · Hex & Bar',
    unitForm: 'token',
    barBundleSize: 10,
    barLabel: 'Silver Bullion Bar',
    visualForm: 'hex-token',
    accessTier: 'standard',
    tagline: 'Brushed fine-silver hexagonal credit chip; bundles into 100 PXC bullion bars.',
  },
  {
    id: 'JDC',
    name: 'Jade Coin',
    shortName: 'Jade Coin',
    category: 'mint',
    pxcRate: 16,
    color: '#18c47a',
    glow: '#7cf5bf',
    grade: 'IMPERIAL JADE · CARVED',
    spec: '14.2 g · Pierced Bi-Disc',
    unitForm: 'coin',
    barBundleSize: null,
    visualForm: 'jade-coin',
    accessTier: 'standard',
    tagline: 'Translucent carved imperial jade coin with pierced square bore, mottled veining & celadon glow.',
  },
  {
    id: 'RSM',
    name: 'Rose Alloy',
    shortName: 'Rose',
    category: 'mint',
    pxcRate: 25,
    color: '#d6a48e',
    glow: '#f0c7b4',
    grade: 'AU-CU 750 · ROSE',
    spec: '18.0 g · Champagne Hex',
    unitForm: 'token',
    barBundleSize: 10,
    barLabel: 'Rose Foil Note',
    visualForm: 'hex-token',
    accessTier: 'premier',
    tagline: 'Warm rose-champagne alloy mint prized for bespoke wraps & raid builds.',
  },
  {
    id: 'JDX',
    name: 'Hex Jade Coin',
    shortName: 'Hex Jade',
    category: 'mint',
    pxcRate: 32,
    color: '#24d990',
    glow: '#9dfad4',
    grade: 'JADEITE · HEX SLAB',
    spec: '19.5 g · Relief Hex',
    unitForm: 'token',
    barBundleSize: null,
    visualForm: 'hex-jade',
    accessTier: 'premier',
    tagline: 'Elongated beveled hexagonal jadeite slab with double recessed border & raised spire-arc relief.',
  },
  {
    id: 'PTM',
    name: 'Platinum Mint',
    shortName: 'Platinum',
    category: 'mint',
    pxcRate: 50,
    color: '#dce2e8',
    glow: '#ffffff',
    grade: 'PT 999.5 · PROOF',
    spec: '1.0 g Eq · Proof Strike',
    unitForm: 'coin',
    barBundleSize: 10,
    barLabel: 'Platinum Assay Bar',
    visualForm: 'proof-coin',
    accessTier: 'metal',
    tagline: 'Radial-brushed proof platinum strike calibrated to Dec 2026 bullion parity.',
  },
  {
    id: 'GDM',
    name: 'Gold Mint',
    shortName: 'Gold',
    category: 'mint',
    pxcRate: 100,
    color: '#e5b94c',
    glow: '#ffe08a',
    grade: 'AU 999.9 · 24 KARAT',
    spec: '500 PXC / Foil Note',
    unitForm: 'coin',
    barBundleSize: 5,
    barLabel: '24K Gold Foil Bar',
    visualForm: 'proof-coin',
    accessTier: 'metal',
    tagline: 'Precision 24K proof gold strike; every 5 coins mint into a 500 PXC Gold Foil Bar.',
  },
  {
    id: 'AMB',
    name: 'Amber',
    shortName: 'Amber',
    category: 'gem',
    pxcRate: 12,
    color: '#f29224',
    glow: '#ffc168',
    grade: 'BALTIC HONEY · GRADE A',
    spec: '4.2 ct · Cushion Cut',
    unitForm: 'gem',
    barBundleSize: null,
    visualForm: 'gem-cushion',
    accessTier: 'open',
    tagline: 'Luminous honey-amber gemstone fueling Ember circuits, wraps & street builds.',
  },
  {
    id: 'JDE',
    name: 'Jade',
    shortName: 'Jade',
    category: 'gem',
    pxcRate: 24,
    color: '#22d38a',
    glow: '#7af4c0',
    grade: 'IMPERIAL JADEITE',
    spec: '3.6 ct · Stepped Cabochon',
    unitForm: 'gem',
    barBundleSize: null,
    visualForm: 'gem-jade',
    accessTier: 'premier',
    tagline: 'Translucent imperial jadeite cabochon with mottled celadon veining & subsurface glow.',
  },
  {
    id: 'SPH',
    name: 'Sapphire',
    shortName: 'Sapphire',
    category: 'gem',
    pxcRate: 60,
    color: '#3b82f6',
    glow: '#8ec0ff',
    grade: 'ROYAL CORUNDUM · VVS',
    spec: '2.4 ct · Emerald Step',
    unitForm: 'gem',
    barBundleSize: null,
    visualForm: 'gem-emerald-cut',
    accessTier: 'metal',
    tagline: 'Deep royal-blue step-cut sapphire required for supercar allocations.',
  },
  {
    id: 'RBY',
    name: 'Ruby',
    shortName: 'Ruby',
    category: 'gem',
    pxcRate: 120,
    color: '#ef3352',
    glow: '#ff8297',
    grade: 'CRIMSON · AAA',
    spec: '1.8 ct · Brilliant Oval',
    unitForm: 'gem',
    barBundleSize: null,
    visualForm: 'gem-oval',
    accessTier: 'aurum',
    tagline: 'High-clarity crimson ruby reserved for hypercar forging and elite liveries.',
  },
  {
    id: 'OPL',
    name: 'Opal Prism',
    shortName: 'Opal',
    category: 'gem',
    pxcRate: 250,
    color: '#a88bff',
    glow: '#6ef3e8',
    grade: 'PRISM 8-GEM · MASTER',
    spec: 'Reeded Halo · Thin-Film',
    unitForm: 'coin',
    barBundleSize: null,
    visualForm: 'prism-coin',
    accessTier: 'aurum',
    tagline: 'Iridescent holographic master coin ringed with eight inset emerald studs.',
  },
] as const;

export const CURRENCY_MAP: Record<CurrencyId, CurrencyDef> = Object.fromEntries(
  CURRENCIES.map((c) => [c.id, c])
) as Record<CurrencyId, CurrencyDef>;

export const CURRENCY_IDS: readonly CurrencyId[] = CURRENCIES.map((c) => c.id);

export type Balances = Record<CurrencyId, number>;

export interface VaultBreakdown {
  bars: number;
  coins: number;
  tokens: number;
  gems: number;
  remainder: number;
  summary: string;
}

export function breakdownVaultHolding(id: CurrencyId, rawAmount: number): VaultBreakdown {
  const def = CURRENCY_MAP[id];
  const amount = Math.max(0, rawAmount);
  const whole = Math.floor(amount + 1e-6);
  const remainder = Math.max(0, Math.round((amount - whole) * 100) / 100);
  let bars = 0;
  let loose = whole;
  if (def.barBundleSize && whole >= def.barBundleSize) {
    bars = Math.floor(whole / def.barBundleSize);
    loose = whole % def.barBundleSize;
  }
  const coins = def.unitForm === 'coin' ? loose : 0;
  const tokens = def.unitForm === 'token' ? loose : 0;
  const gems = def.unitForm === 'gem' ? loose : 0;

  const parts: string[] = [];
  if (bars > 0) parts.push(`${bars} ${def.barLabel ? (bars === 1 ? def.barLabel.split(' ').pop() : `${def.barLabel.split(' ').pop()}s`) : (bars === 1 ? 'Bar' : 'Bars')}`);
  if (coins > 0) parts.push(`${coins} ${coins === 1 ? 'Coin' : 'Coins'}`);
  if (tokens > 0) parts.push(`${tokens} ${tokens === 1 ? 'Token' : 'Tokens'}`);
  if (gems > 0) parts.push(`${gems} ${gems === 1 ? 'Gem' : 'Gems'}`);
  if (parts.length === 0) parts.push(remainder > 0 ? `${remainder} ${id}` : 'Empty');

  return { bars, coins, tokens, gems, remainder, summary: parts.join(' · ') };
}

export function totalVaultPhysicalCounts(balances: Balances): {
  bars: number;
  coins: number;
  tokens: number;
  gems: number;
} {
  let bars = 0;
  let coins = 0;
  let tokens = 0;
  let gems = 0;
  for (const id of CURRENCY_IDS) {
    const b = breakdownVaultHolding(id, balances[id] || 0);
    bars += b.bars;
    coins += b.coins;
    tokens += b.tokens;
    gems += b.gems;
  }
  return { bars, coins, tokens, gems };
}

export function totalBalancesInPxc(balances: Balances): number {
  let sum = 0;
  for (const id of CURRENCY_IDS) {
    sum += (balances[id] || 0) * CURRENCY_MAP[id].pxcRate;
  }
  return Math.round(sum * 100) / 100;
}

export function convertFixedAmount(
  from: CurrencyId,
  to: CurrencyId,
  amount: number,
  feePct = 0
): { grossOut: number; feePxc: number; netOut: number; rate: number } {
  const fromDef = CURRENCY_MAP[from];
  const toDef = CURRENCY_MAP[to];
  const rate = fromDef.pxcRate / toDef.pxcRate;
  const pxcVal = Math.max(0, amount) * fromDef.pxcRate;
  const feePxc = pxcVal * Math.max(0, feePct);
  const netPxc = Math.max(0, pxcVal - feePxc);
  return {
    grossOut: pxcVal / toDef.pxcRate,
    feePxc,
    netOut: netPxc / toDef.pxcRate,
    rate,
  };
}

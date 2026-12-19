import React, { createContext, useContext, useEffect, useMemo, useReducer } from 'react';
import {
  CARDS,
  CARD_MAP,
  cardHasRight,
  firstCardWithTier,
  type CardFinishId,
  type CardId,
  type PurchaseRight,
} from '../data/cards';
import {
  BASE_DAILY_FREE_MATCHES,
  GARAGE_CARS,
  GARAGE_SKINS,
  MATCH_MODES,
  computeTieredMatchTerms,
  type PriceRecipe,
} from '../data/catalog';
import {
  CURRENCIES,
  CURRENCY_IDS,
  CURRENCY_MAP,
  convertFixedAmount,
  totalBalancesInPxc,
  type Balances,
  type CurrencyId,
} from '../data/currencies';
import { REGION_MAP, type PricingMode, type RegionInfo } from '../data/regions';

export type AppTab = 'wallet' | 'vault' | 'cards' | 'swap' | 'garage' | 'matches';

export interface CardRuntimeState {
  id: CardId;
  subscribed: boolean;
  balancePxc: number;
  spentTodayPxc: number;
  totalSpentPxc: number;
  dailyLimitPxc: number | null;
  frozen: boolean;
  finish: CardFinishId;
  revealed: boolean;
  monthlyClaimedMonth: number;
  startedMonth: number;
  usageCount: number;
}

export interface ActivityEntry {
  id: string;
  kind: 'income' | 'outcome' | 'swap' | 'sub' | 'match' | 'topup' | 'transfer' | 'daily';
  title: string;
  subtitle: string;
  /** Positive for inflows/earnings/deposits, negative for spending. Zero for internal transfers/swaps. */
  pxcDelta: number;
  badge: string;
  day: number;
  timestamp: string;
  cardId?: CardId;
}

export interface MatchOutcome {
  id: string;
  modeId: string;
  modeName: string;
  serverTier: string;
  won: boolean;
  usedFreeTickets: number;
  entryLabel: string;
  reward: PriceRecipe;
  rewardPxc: number;
  cardId: CardId;
}

export interface WalletState {
  balances: Balances;
  cards: Record<CardId, CardRuntimeState>;
  activeCardId: CardId;
  regionCode: string;
  pricingMode: PricingMode;
  privacyMasked: boolean;
  auraIntensity: number;
  simDay: number;
  simMonth: number;
  streakDays: number;
  dailyClaimedDay: number;
  freeMatchTickets: number;
  matchesPlayed: number;
  matchesWon: number;
  ownedCars: string[];
  ownedSkins: string[];
  equippedCarId: string | null;
  equippedSkinId: string | null;
  previewCarId: string;
  previewSkinId: string | null;
  activity: ActivityEntry[];
  lastMatchOutcome: MatchOutcome | null;
  vaultPulseNonce: number;
}

const STORAGE_KEY = 'aurex_pixel_wallet_v2';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function nowTimeLabel(day: number): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `Day ${day} · ${hh}:${mm}`;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function recipeToPxc(recipe: PriceRecipe): number {
  let sum = 0;
  for (const [k, v] of Object.entries(recipe)) {
    if (!v) continue;
    sum += v * CURRENCY_MAP[k as CurrencyId].pxcRate;
  }
  return round2(sum);
}

export function formatRecipe(recipe: PriceRecipe): string {
  return Object.entries(recipe)
    .filter(([, v]) => (v ?? 0) > 0)
    .map(([k, v]) => `${round2(v!)} ${k}`)
    .join(' + ');
}

export function currencyRequiredRight(id: CurrencyId): PurchaseRight | null {
  switch (id) {
    case 'PXC':
      return null;
    case 'CPM':
    case 'SVM':
    case 'JDC':
      return 'standard-mints';
    case 'RSM':
    case 'PTM':
    case 'GDM':
      return 'all-mints';
    case 'AMB':
    case 'JDE':
    case 'JDX':
      return 'amber-jade';
    case 'SPH':
    case 'RBY':
    case 'OPL':
      return 'all-gems';
  }
}

export function createInitialState(): WalletState {
  const cards = {} as Record<CardId, CardRuntimeState>;
  for (const def of CARDS) {
    cards[def.id] = {
      id: def.id,
      subscribed: def.monthlyPxc === 0 || def.id === 'jade-premier',
      balancePxc:
        def.id === 'stealth-core'
          ? 42
          : def.id === 'ember-pocket'
            ? 18
            : def.id === 'jade-premier'
              ? 110
              : 0,
      spentTodayPxc: def.id === 'jade-premier' ? 24 : def.id === 'ember-pocket' ? 6 : 0,
      totalSpentPxc: def.id === 'jade-premier' ? 185 : def.id === 'stealth-core' ? 48 : 22,
      dailyLimitPxc: def.defaultDailyLimitPxc,
      frozen: false,
      finish: def.defaultFinish,
      revealed: false,
      monthlyClaimedMonth: def.id === 'jade-premier' ? 1 : 0,
      startedMonth: def.monthlyPxc === 0 || def.id === 'jade-premier' ? 1 : 0,
      usageCount: def.id === 'jade-premier' ? 14 : def.id === 'ember-pocket' ? 9 : 4,
    };
  }

  return {
    balances: {
      PXC: 260,
      CPM: 24,
      SVM: 12,
      JDC: 6,
      RSM: 6,
      JDX: 4,
      PTM: 4,
      GDM: 12,
      AMB: 5,
      JDE: 4,
      SPH: 2,
      RBY: 1,
      OPL: 2,
    },
    cards,
    activeCardId: 'jade-premier',
    regionCode: 'ZA',
    pricingMode: 'parity',
    privacyMasked: false,
    auraIntensity: 1,
    simDay: 1,
    simMonth: 1,
    streakDays: 2,
    dailyClaimedDay: 0,
    freeMatchTickets: 2,
    matchesPlayed: 11,
    matchesWon: 7,
    ownedCars: ['car-kuro-s1'],
    ownedSkins: ['skin-obsidian-wave'],
    equippedCarId: 'car-kuro-s1',
    equippedSkinId: 'skin-obsidian-wave',
    previewCarId: 'car-kuro-s1',
    previewSkinId: null,
    lastMatchOutcome: null,
    vaultPulseNonce: 0,
    activity: [
      {
        id: 'seed-1',
        kind: 'income',
        title: 'Jade Canyon Cup · 1st',
        subtitle: 'Dedicated 60 Hz · +24 PXC + 1 JDC',
        pxcDelta: 40,
        badge: 'WIN',
        day: 1,
        timestamp: 'Day 1 · 09:40',
        cardId: 'jade-premier',
      },
      {
        id: 'seed-2',
        kind: 'sub',
        title: 'Imperial Jade Monthly',
        subtitle: 'Dedicated 60 Hz · +10 PXC + 1 JDC',
        pxcDelta: -18,
        badge: 'SUB',
        day: 1,
        timestamp: 'Day 1 · 08:15',
        cardId: 'jade-premier',
      },
      {
        id: 'seed-3',
        kind: 'outcome',
        title: 'Obsidian Wrap',
        subtitle: '6 PXC + 1 CPM · Garage',
        pxcDelta: -8,
        badge: 'SKIN',
        day: 1,
        timestamp: 'Day 1 · 07:52',
        cardId: 'stealth-core',
      },
      {
        id: 'seed-4',
        kind: 'swap',
        title: 'Converted PXC → Hex Jade Coin',
        subtitle: '128 PXC → 4 JDX (Fixed Reserve)',
        pxcDelta: 0,
        badge: 'SWAP',
        day: 1,
        timestamp: 'Day 1 · 06:20',
      },
    ],
  };
}

function loadSavedState(): WalletState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<WalletState>;
    const base = createInitialState();
    if (!parsed.balances || !parsed.cards) return base;
    const mergedBalances = { ...base.balances };
    for (const id of CURRENCY_IDS) {
      const v = parsed.balances[id];
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) mergedBalances[id] = v;
    }
    const mergedCards = { ...base.cards };
    for (const def of CARDS) {
      const c = parsed.cards[def.id];
      if (c && typeof c.balancePxc === 'number') {
        const validFinish = def.finishes.some((f) => f.id === c.finish) ? c.finish : def.defaultFinish;
        mergedCards[def.id] = {
          ...base.cards[def.id],
          ...c,
          id: def.id,
          finish: validFinish,
          subscribed: def.monthlyPxc === 0 ? true : Boolean(c.subscribed),
          balancePxc: Math.max(0, round2(c.balancePxc)),
        };
      }
    }
    return {
      ...base,
      ...parsed,
      balances: mergedBalances,
      cards: mergedCards,
      regionCode: parsed.regionCode && REGION_MAP[parsed.regionCode] ? parsed.regionCode : base.regionCode,
      activeCardId: parsed.activeCardId && CARD_MAP[parsed.activeCardId] ? parsed.activeCardId : base.activeCardId,
      lastMatchOutcome: null,
    };
  } catch {
    return createInitialState();
  }
}

export interface ActionResult {
  ok: boolean;
  message: string;
  outcome?: MatchOutcome;
}

type WalletAction =
  | { type: 'SET_STATE'; next: WalletState }
  | { type: 'RESET' };

function reducer(state: WalletState, action: WalletAction): WalletState {
  switch (action.type) {
    case 'SET_STATE':
      return action.next;
    case 'RESET':
      return createInitialState();
  }
}

export interface WalletContextValue {
  state: WalletState;
  region: RegionInfo;
  activeCard: CardRuntimeState;
  activeCardDef: (typeof CARDS)[number];
  vaultTotalPxc: number;
  cardsTotalPxc: number;
  netWorthPxc: number;
  incomePxc: number;
  outcomePxc: number;
  bestSwapFeePct: number;
  bonusDailyMatches: number;
  canClaimDaily: boolean;
  setActiveCard: (id: CardId) => void;
  setCardFinish: (id: CardId, finish: CardFinishId) => void;
  toggleCardFreeze: (id: CardId) => void;
  toggleCardReveal: (id: CardId) => void;
  setCardDailyLimit: (id: CardId, limitPxc: number | null) => void;
  setRegionCode: (code: string) => void;
  setPricingMode: (mode: PricingMode) => void;
  togglePrivacy: () => void;
  setAuraIntensity: (val: number) => void;
  setPreviewCar: (carId: string) => void;
  setPreviewSkin: (skinId: string | null) => void;
  equipCar: (carId: string) => void;
  equipSkin: (skinId: string | null) => void;
  topUpCard: (opts: { cardId: CardId; pxcAmount: number; source: 'vault' | 'fiat' }) => ActionResult;
  depositVaultFiat: (pxcAmount: number, currencyId?: CurrencyId) => ActionResult;
  transferFunds: (opts: { from: CardId | 'vault'; to: CardId | 'vault'; pxcAmount: number }) => ActionResult;
  swapCurrency: (opts: { from: CurrencyId; to: CurrencyId; amount: number }) => ActionResult;
  subscribeCard: (opts: { cardId: CardId; payFromCardId: CardId | 'vault' }) => ActionResult;
  cancelSubscription: (cardId: CardId) => ActionResult;
  claimMonthlyStipend: (cardId: CardId) => ActionResult;
  buyCarOrSkin: (opts: {
    kind: 'car' | 'skin';
    itemId: string;
    cardId: CardId;
    cardPxcUsed: number;
    autoConvertShortage: boolean;
  }) => ActionResult;
  claimDailyLogin: () => ActionResult;
  playMatch: (opts: {
    modeId: string;
    cardId: CardId;
    useFreeTickets: boolean;
  }) => ActionResult;
  clearMatchOutcome: () => void;
  advanceDay: () => void;
  advanceMonth: () => void;
  resetDemo: () => void;
  getAuroraActivity: () => number;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export const WalletProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(reducer, undefined, loadSavedState);

  useEffect(() => {
    try {
      const toSave = { ...state, lastMatchOutcome: null };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch {
      // Ignore storage quota errors in sandboxed iframes
    }
  }, [state]);

  const region = REGION_MAP[state.regionCode] || REGION_MAP.ZA;
  const activeCard = state.cards[state.activeCardId];
  const activeCardDef = CARD_MAP[state.activeCardId];

  const vaultTotalPxc = useMemo(() => totalBalancesInPxc(state.balances), [state.balances]);
  const cardsTotalPxc = useMemo(
    () => round2(Object.values(state.cards).reduce((s, c) => s + c.balancePxc, 0)),
    [state.cards]
  );
  const netWorthPxc = round2(vaultTotalPxc + cardsTotalPxc);

  const { incomePxc, outcomePxc } = useMemo(() => {
    let inc = 0;
    let out = 0;
    for (const a of state.activity) {
      if (a.pxcDelta > 0) inc += a.pxcDelta;
      else if (a.pxcDelta < 0) out += Math.abs(a.pxcDelta);
    }
    return { incomePxc: round2(inc), outcomePxc: round2(out) };
  }, [state.activity]);

  const bestSwapFeePct = useMemo(() => {
    let best = 0.02;
    for (const def of CARDS) {
      if (state.cards[def.id].subscribed && def.swapFeePct < best) best = def.swapFeePct;
    }
    return best;
  }, [state.cards]);

  const bonusDailyMatches = useMemo(() => {
    let best = 0;
    for (const def of CARDS) {
      if (state.cards[def.id].subscribed && def.bonusDailyMatches > best) best = def.bonusDailyMatches;
    }
    return best;
  }, [state.cards]);

  const canClaimDaily = state.dailyClaimedDay < state.simDay;

  const commit = (next: WalletState) => dispatch({ type: 'SET_STATE', next });

  const pushActivity = (entry: Omit<ActivityEntry, 'id' | 'day' | 'timestamp'>): ActivityEntry => ({
    ...entry,
    id: makeId('act'),
    day: state.simDay,
    timestamp: nowTimeLabel(state.simDay),
  });

  const value: WalletContextValue = {
    state,
    region,
    activeCard,
    activeCardDef,
    vaultTotalPxc,
    cardsTotalPxc,
    netWorthPxc,
    incomePxc,
    outcomePxc,
    bestSwapFeePct,
    bonusDailyMatches,
    canClaimDaily,

    setActiveCard: (id) => commit({ ...state, activeCardId: id }),

    setCardFinish: (id, finish) =>
      commit({
        ...state,
        cards: { ...state.cards, [id]: { ...state.cards[id], finish } },
      }),

    toggleCardFreeze: (id) =>
      commit({
        ...state,
        cards: { ...state.cards, [id]: { ...state.cards[id], frozen: !state.cards[id].frozen } },
      }),

    toggleCardReveal: (id) =>
      commit({
        ...state,
        cards: { ...state.cards, [id]: { ...state.cards[id], revealed: !state.cards[id].revealed } },
      }),

    setCardDailyLimit: (id, limitPxc) =>
      commit({
        ...state,
        cards: { ...state.cards, [id]: { ...state.cards[id], dailyLimitPxc: limitPxc } },
      }),

    setRegionCode: (code) => {
      if (!REGION_MAP[code]) return;
      commit({ ...state, regionCode: code });
    },

    setPricingMode: (mode) => commit({ ...state, pricingMode: mode }),
    togglePrivacy: () => commit({ ...state, privacyMasked: !state.privacyMasked }),
    setAuraIntensity: (val) => commit({ ...state, auraIntensity: Math.max(0.2, Math.min(1.5, val)) }),
    setPreviewCar: (carId) => commit({ ...state, previewCarId: carId }),
    setPreviewSkin: (skinId) => commit({ ...state, previewSkinId: skinId }),
    equipCar: (carId) => {
      if (!state.ownedCars.includes(carId)) return;
      commit({ ...state, equippedCarId: carId, previewCarId: carId });
    },
    equipSkin: (skinId) => {
      if (skinId && !state.ownedSkins.includes(skinId)) return;
      commit({ ...state, equippedSkinId: skinId, previewSkinId: skinId });
    },

    topUpCard: ({ cardId, pxcAmount, source }) => {
      const amt = round2(pxcAmount);
      if (amt <= 0) return { ok: false, message: 'Enter an amount greater than 0.' };
      const card = state.cards[cardId];
      if (!card.subscribed) return { ok: false, message: `Activate ${CARD_MAP[cardId].name} first.` };
      if (card.frozen) return { ok: false, message: `${CARD_MAP[cardId].name} is frozen.` };
      const nextBalances = { ...state.balances };
      if (source === 'vault') {
        if (nextBalances.PXC + 1e-6 < amt) return { ok: false, message: 'Not enough Pixel Coins in Vault.' };
        nextBalances.PXC = round2(Math.max(0, nextBalances.PXC - amt));
      }
      const nextCards = {
        ...state.cards,
        [cardId]: { ...card, balancePxc: round2(card.balancePxc + amt) },
      };
      const entry = pushActivity({
        kind: 'topup',
        title: `Top-Up · ${CARD_MAP[cardId].name}`,
        subtitle: source === 'vault' ? `Moved ${amt} PXC from Vault` : `Purchased ${amt} PXC (${region.currency})`,
        pxcDelta: source === 'fiat' ? amt : 0,
        badge: 'TOP UP',
        cardId,
      });
      commit({
        ...state,
        balances: nextBalances,
        cards: nextCards,
        activity: [entry, ...state.activity].slice(0, 60),
        vaultPulseNonce: state.vaultPulseNonce + 1,
      });
      return { ok: true, message: `Loaded ${amt} PXC onto ${CARD_MAP[cardId].name}.` };
    },

    depositVaultFiat: (pxcAmount, currencyId = 'PXC') => {
      const amt = round2(pxcAmount);
      if (amt <= 0) return { ok: false, message: 'Enter a valid amount.' };
      const def = CURRENCY_MAP[currencyId];
      const units = round2(amt / def.pxcRate);
      const nextBalances = {
        ...state.balances,
        [currencyId]: round2(state.balances[currencyId] + units),
      };
      const entry = pushActivity({
        kind: 'income',
        title: `Bought ${units} ${def.name}`,
        subtitle: `${region.country} fixed rate · Stored in Vault`,
        pxcDelta: amt,
        badge: 'BUY',
      });
      commit({
        ...state,
        balances: nextBalances,
        activity: [entry, ...state.activity].slice(0, 60),
        vaultPulseNonce: state.vaultPulseNonce + 1,
      });
      return { ok: true, message: `Added ${units} ${currencyId} to your Vault.` };
    },

    transferFunds: ({ from, to, pxcAmount }) => {
      const amt = round2(pxcAmount);
      if (amt <= 0 || from === to) return { ok: false, message: 'Pick two different accounts and an amount.' };
      const nextBalances = { ...state.balances };
      const nextCards = { ...state.cards };

      if (from === 'vault') {
        if (nextBalances.PXC + 1e-6 < amt) return { ok: false, message: 'Insufficient Vault PXC.' };
        nextBalances.PXC = round2(nextBalances.PXC - amt);
      } else {
        const c = nextCards[from];
        if (c.frozen) return { ok: false, message: `${CARD_MAP[from].name} is frozen.` };
        if (c.balancePxc + 1e-6 < amt) return { ok: false, message: `Insufficient balance on ${CARD_MAP[from].name}.` };
        nextCards[from] = { ...c, balancePxc: round2(c.balancePxc - amt) };
      }

      if (to === 'vault') {
        nextBalances.PXC = round2(nextBalances.PXC + amt);
      } else {
        const c = nextCards[to];
        if (!c.subscribed) return { ok: false, message: `${CARD_MAP[to].name} is not active.` };
        nextCards[to] = { ...c, balancePxc: round2(c.balancePxc + amt) };
      }

      const fromLabel = from === 'vault' ? 'Vault' : CARD_MAP[from].name;
      const toLabel = to === 'vault' ? 'Vault' : CARD_MAP[to].name;
      const entry = pushActivity({
        kind: 'transfer',
        title: `${fromLabel} → ${toLabel}`,
        subtitle: `Internal instant transfer · ${amt} PXC`,
        pxcDelta: 0,
        badge: 'MOVE',
      });
      commit({
        ...state,
        balances: nextBalances,
        cards: nextCards,
        activity: [entry, ...state.activity].slice(0, 60),
        vaultPulseNonce: state.vaultPulseNonce + 1,
      });
      return { ok: true, message: `Transferred ${amt} PXC from ${fromLabel} to ${toLabel}.` };
    },

    swapCurrency: ({ from, to, amount }) => {
      if (from === to) return { ok: false, message: 'Choose two different currencies.' };
      const amt = round2(amount);
      if (amt <= 0) return { ok: false, message: 'Enter an amount to convert.' };
      if (state.balances[from] + 1e-6 < amt) return { ok: false, message: `Insufficient ${CURRENCY_MAP[from].name}.` };

      const reqRight = currencyRequiredRight(to);
      if (reqRight) {
        const anyCardHasRight = CARDS.some((c) => state.cards[c.id].subscribed && c.rights.includes(reqRight));
        if (!anyCardHasRight) {
          const needed = CARDS.find((c) => c.rights.includes(reqRight))!;
          return {
            ok: false,
            message: `Requires ${needed.name} card rights to mint/acquire ${CURRENCY_MAP[to].name}.`,
          };
        }
      }

      const { netOut, feePxc } = convertFixedAmount(from, to, amt, bestSwapFeePct);
      const outRounded = Math.floor(netOut * 1000) / 1000;
      if (outRounded <= 0) return { ok: false, message: 'Converted amount is too small.' };

      const nextBalances = {
        ...state.balances,
        [from]: round2(Math.max(0, state.balances[from] - amt)),
        [to]: round2(state.balances[to] + outRounded),
      };
      const entry = pushActivity({
        kind: 'swap',
        title: `Swap ${from} → ${to}`,
        subtitle: `${amt} ${from} → ${round2(outRounded)} ${to}${feePxc > 0 ? ` (${round2(feePxc)} PXC fee)` : ' (0% fee)'}`,
        pxcDelta: feePxc > 0 ? -round2(feePxc) : 0,
        badge: 'SWAP',
      });
      commit({
        ...state,
        balances: nextBalances,
        activity: [entry, ...state.activity].slice(0, 60),
        vaultPulseNonce: state.vaultPulseNonce + 1,
      });
      return { ok: true, message: `Converted ${amt} ${from} into ${round2(outRounded)} ${to}.` };
    },

    subscribeCard: ({ cardId, payFromCardId }) => {
      const def = CARD_MAP[cardId];
      const target = state.cards[cardId];
      if (target.subscribed) return { ok: false, message: `${def.name} is already active.` };
      const cost = def.monthlyPxc;
      const nextBalances = { ...state.balances };
      const nextCards = { ...state.cards };

      if (cost > 0) {
        if (payFromCardId === 'vault') {
          if (nextBalances.PXC + 1e-6 < cost) return { ok: false, message: `Need ${cost} PXC in Vault.` };
          nextBalances.PXC = round2(nextBalances.PXC - cost);
        } else {
          const payer = nextCards[payFromCardId];
          if (payer.balancePxc + 1e-6 < cost) {
            return { ok: false, message: `Need ${cost} PXC on ${CARD_MAP[payFromCardId].name}.` };
          }
          nextCards[payFromCardId] = { ...payer, balancePxc: round2(payer.balancePxc - cost) };
        }
      }

      // Immediately credit the first month's stipend
      for (const [k, v] of Object.entries(def.monthlyStipend)) {
        if (!v) continue;
        nextBalances[k as CurrencyId] = round2(nextBalances[k as CurrencyId] + v);
      }

      nextCards[cardId] = {
        ...target,
        subscribed: true,
        frozen: false,
        startedMonth: state.simMonth,
        monthlyClaimedMonth: state.simMonth,
      };
      const stipendStr = formatRecipe(def.monthlyStipend);
      const entry = pushActivity({
        kind: 'sub',
        title: `Activated ${def.name}`,
        subtitle: stipendStr ? `${cost} PXC/mo · Stipend: ${stipendStr}` : `${cost} PXC/mo`,
        pxcDelta: -cost,
        badge: 'SUB',
        cardId,
      });
      commit({
        ...state,
        balances: nextBalances,
        cards: nextCards,
        activeCardId: cardId,
        activity: [entry, ...state.activity].slice(0, 60),
        vaultPulseNonce: state.vaultPulseNonce + 1,
      });
      return { ok: true, message: `${def.name} activated! Monthly stipend added to your Vault.` };
    },

    cancelSubscription: (cardId) => {
      const def = CARD_MAP[cardId];
      if (def.monthlyPxc === 0) return { ok: false, message: 'Free cards stay active forever.' };
      const c = state.cards[cardId];
      if (!c.subscribed) return { ok: false, message: 'Card is not subscribed.' };
      const refundToVault = c.balancePxc;
      const nextBalances = { ...state.balances, PXC: round2(state.balances.PXC + refundToVault) };
      const nextCards = {
        ...state.cards,
        [cardId]: { ...c, subscribed: false, balancePxc: 0 },
      };
      const entry = pushActivity({
        kind: 'sub',
        title: `Canceled ${def.name}`,
        subtitle: refundToVault > 0 ? `Returned ${refundToVault} PXC to Vault` : 'Subscription ended',
        pxcDelta: 0,
        badge: 'END',
        cardId,
      });
      commit({
        ...state,
        balances: nextBalances,
        cards: nextCards,
        activeCardId: state.activeCardId === cardId ? 'stealth-core' : state.activeCardId,
        activity: [entry, ...state.activity].slice(0, 60),
      });
      return { ok: true, message: `Canceled ${def.name}.${refundToVault > 0 ? ` Moved ${refundToVault} PXC back to Vault.` : ''}` };
    },

    claimMonthlyStipend: (cardId) => {
      const def = CARD_MAP[cardId];
      const c = state.cards[cardId];
      if (!c.subscribed || def.monthlyPxc === 0) return { ok: false, message: 'No monthly stipend on this card.' };
      if (c.monthlyClaimedMonth >= state.simMonth) return { ok: false, message: 'Already claimed for this month.' };
      const nextBalances = { ...state.balances };
      for (const [k, v] of Object.entries(def.monthlyStipend)) {
        if (!v) continue;
        nextBalances[k as CurrencyId] = round2(nextBalances[k as CurrencyId] + v);
      }
      const nextCards = { ...state.cards, [cardId]: { ...c, monthlyClaimedMonth: state.simMonth } };
      const stipendPxc = recipeToPxc(def.monthlyStipend);
      const entry = pushActivity({
        kind: 'income',
        title: `${def.name} Monthly Drop`,
        subtitle: formatRecipe(def.monthlyStipend),
        pxcDelta: stipendPxc,
        badge: 'PERK',
        cardId,
      });
      commit({
        ...state,
        balances: nextBalances,
        cards: nextCards,
        activity: [entry, ...state.activity].slice(0, 60),
        vaultPulseNonce: state.vaultPulseNonce + 1,
      });
      return { ok: true, message: `Claimed ${formatRecipe(def.monthlyStipend)}!` };
    },

    buyCarOrSkin: ({ kind, itemId, cardId, cardPxcUsed, autoConvertShortage }) => {
      const item =
        kind === 'car'
          ? GARAGE_CARS.find((c) => c.id === itemId)
          : GARAGE_SKINS.find((s) => s.id === itemId);
      if (!item) return { ok: false, message: 'Item not found.' };
      if (kind === 'car' && state.ownedCars.includes(itemId)) return { ok: false, message: 'Already in your Garage.' };
      if (kind === 'skin' && state.ownedSkins.includes(itemId)) return { ok: false, message: 'Already unlocked.' };

      const card = state.cards[cardId];
      const def = CARD_MAP[cardId];
      if (!card.subscribed) return { ok: false, message: `${def.name} is not active.` };
      if (card.frozen) return { ok: false, message: `${def.name} is frozen.` };
      if (!cardHasRight(cardId, item.requiredRight)) {
        return {
          ok: false,
          message: `${def.name} lacks purchasing rights for ${item.name}. Switch to a higher-tier card.`,
        };
      }

      const totalPxcCost = recipeToPxc(item.price);
      if (card.dailyLimitPxc !== null && card.spentTodayPxc + totalPxcCost > card.dailyLimitPxc + 1e-6) {
        return {
          ok: false,
          message: `Exceeds ${def.name} daily limit (${card.spentTodayPxc}/${card.dailyLimitPxc} PXC used today).`,
        };
      }

      const nextBalances = { ...state.balances };
      let nextCardBal = card.balancePxc;
      let extraPxcNeeded = 0;

      // 1. Direct PXC line
      const directPxc = item.price.PXC ?? 0;
      const fromCard = Math.min(round2(Math.max(0, cardPxcUsed)), nextCardBal, totalPxcCost);
      nextCardBal = round2(nextCardBal - fromCard);

      // Card PXC covers directPxc first, remainder goes toward auto-converted shortage
      const directCoveredByCard = Math.min(directPxc, fromCard);
      let directRemaining = round2(directPxc - directCoveredByCard);
      let cardExcessForConvert = round2(fromCard - directCoveredByCard);

      if (directRemaining > 0) {
        if (nextBalances.PXC + 1e-6 < directRemaining) {
          return { ok: false, message: `Need ${round2(directRemaining - nextBalances.PXC)} more PXC.` };
        }
        nextBalances.PXC = round2(nextBalances.PXC - directRemaining);
      }

      // 2. Non-PXC currency lines (mints & gems)
      for (const [k, qty] of Object.entries(item.price)) {
        const cid = k as CurrencyId;
        if (cid === 'PXC' || !qty) continue;
        const have = nextBalances[cid];
        if (have + 1e-6 >= qty) {
          nextBalances[cid] = round2(Math.max(0, have - qty));
        } else {
          if (!autoConvertShortage) {
            return {
              ok: false,
              message: `Missing ${round2(qty - have)} ${CURRENCY_MAP[cid].name}. Enable Auto-Convert or swap in Exchange.`,
            };
          }
          const shortQty = qty - have;
          nextBalances[cid] = 0;
          const rawPxc = shortQty * CURRENCY_MAP[cid].pxcRate;
          extraPxcNeeded += rawPxc * (1 + def.swapFeePct);
        }
      }

      extraPxcNeeded = round2(extraPxcNeeded);
      if (extraPxcNeeded > 0) {
        const fromCardExcess = Math.min(cardExcessForConvert, extraPxcNeeded);
        cardExcessForConvert = round2(cardExcessForConvert - fromCardExcess);
        const stillNeeded = round2(extraPxcNeeded - fromCardExcess);
        if (nextBalances.PXC + 1e-6 < stillNeeded) {
          return {
            ok: false,
            message: `Auto-convert needs ${round2(stillNeeded - nextBalances.PXC)} more PXC in Vault.`,
          };
        }
        nextBalances.PXC = round2(nextBalances.PXC - stillNeeded);
      }

      // Return any unused card excess
      if (cardExcessForConvert > 0) {
        nextCardBal = round2(nextCardBal + cardExcessForConvert);
      }

      // 3. Cashback credit to card
      const cashback = round2(totalPxcCost * def.cashbackPct);
      nextCardBal = round2(nextCardBal + cashback);

      const nextCards = {
        ...state.cards,
        [cardId]: {
          ...card,
          balancePxc: nextCardBal,
          spentTodayPxc: round2(card.spentTodayPxc + totalPxcCost),
          totalSpentPxc: round2(card.totalSpentPxc + totalPxcCost),
          usageCount: card.usageCount + 1,
        },
      };

      const entry = pushActivity({
        kind: 'outcome',
        title: `Bought ${item.name}`,
        subtitle: `${formatRecipe(item.price)} · ${def.name}${cashback > 0 ? ` (+${cashback} PXC back)` : ''}`,
        pxcDelta: -round2(totalPxcCost - cashback),
        badge: kind === 'car' ? 'CAR' : 'SKIN',
        cardId,
      });

      commit({
        ...state,
        balances: nextBalances,
        cards: nextCards,
        ownedCars: kind === 'car' ? [...state.ownedCars, itemId] : state.ownedCars,
        ownedSkins: kind === 'skin' ? [...state.ownedSkins, itemId] : state.ownedSkins,
        equippedCarId: kind === 'car' ? itemId : state.equippedCarId,
        equippedSkinId: kind === 'skin' ? itemId : state.equippedSkinId,
        previewCarId: kind === 'car' ? itemId : state.previewCarId,
        previewSkinId: kind === 'skin' ? itemId : state.previewSkinId,
        activity: [entry, ...state.activity].slice(0, 60),
        vaultPulseNonce: state.vaultPulseNonce + 1,
      });
      return {
        ok: true,
        message: `Unlocked ${item.name}!${cashback > 0 ? ` +${cashback} PXC cashback.` : ''}`,
      };
    },

    claimDailyLogin: () => {
      if (state.dailyClaimedDay >= state.simDay) {
        return { ok: false, message: 'Today’s 3 free matches are already claimed.' };
      }
      const nextStreak = state.dailyClaimedDay === state.simDay - 1 ? (state.streakDays % 7) + 1 : 1;
      const totalAdded = BASE_DAILY_FREE_MATCHES + bonusDailyMatches;
      const entry = pushActivity({
        kind: 'daily',
        title: `Daily Login · Day ${nextStreak}`,
        subtitle:
          bonusDailyMatches > 0
            ? `${BASE_DAILY_FREE_MATCHES} free matches + ${bonusDailyMatches} card perk bonus`
            : `${BASE_DAILY_FREE_MATCHES} free matches only`,
        pxcDelta: 0,
        badge: 'DAILY',
      });
      commit({
        ...state,
        dailyClaimedDay: state.simDay,
        streakDays: nextStreak,
        freeMatchTickets: state.freeMatchTickets + totalAdded,
        activity: [entry, ...state.activity].slice(0, 60),
      });
      return {
        ok: true,
        message:
          bonusDailyMatches > 0
            ? `Claimed ${BASE_DAILY_FREE_MATCHES} free matches (+${bonusDailyMatches} sub card bonus)!`
            : `Claimed ${BASE_DAILY_FREE_MATCHES} free matches!`,
      };
    },

    playMatch: ({ modeId, cardId, useFreeTickets }) => {
      const mode = MATCH_MODES.find((m) => m.id === modeId);
      if (!mode) return { ok: false, message: 'Match mode not found.' };
      const card = state.cards[cardId];
      const def = CARD_MAP[cardId];
      if (!card.subscribed) return { ok: false, message: `${def.name} is not active.` };
      if (card.frozen) return { ok: false, message: `${def.name} is frozen.` };
      if (!cardHasRight(cardId, 'matches')) return { ok: false, message: `${def.name} cannot pay match entries.` };
      if (def.tierRank < mode.minTierRank) {
        const need = firstCardWithTier(mode.minTierRank);
        return { ok: false, message: `${mode.name} requires ${need.name} (${need.serverTier}) or higher.` };
      }

      const terms = computeTieredMatchTerms(mode, def);
      const nextBalances = { ...state.balances };
      let nextCardBal = card.balancePxc;
      let nextTickets = state.freeMatchTickets;
      let usedFree = 0;
      let spentPxc = 0;
      let entryLabel = '';
      let activeServerTier = def.serverTier;

      if (useFreeTickets && mode.freeTicketsCost !== null) {
        if (nextTickets < mode.freeTicketsCost) {
          return { ok: false, message: `Need ${mode.freeTicketsCost} free match ticket(s).` };
        }
        nextTickets -= mode.freeTicketsCost;
        usedFree = mode.freeTicketsCost;
        entryLabel = `${usedFree} Free Ticket${usedFree > 1 ? 's' : ''}`;
        activeServerTier = 'P2P Relay (Free Ticket)';
      } else {
        // Deduct tier-scaled PXC entry + exact non-PXC currencies (higher tier = higher server quality & higher entry price)
        for (const [k, rawQty] of Object.entries(terms.entryCost)) {
          const cid = k as CurrencyId;
          if (!rawQty) continue;
          if (cid === 'PXC') {
            const qty = round2(rawQty);
            const fromCard = Math.min(nextCardBal, qty);
            const fromVault = round2(qty - fromCard);
            if (nextBalances.PXC + 1e-6 < fromVault) {
              return { ok: false, message: `Need ${round2(fromVault - nextBalances.PXC)} more PXC.` };
            }
            nextCardBal = round2(nextCardBal - fromCard);
            nextBalances.PXC = round2(nextBalances.PXC - fromVault);
            spentPxc += qty;
          } else {
            if (nextBalances[cid] + 1e-6 < rawQty) {
              return { ok: false, message: `Need ${round2(rawQty - nextBalances[cid])} more ${CURRENCY_MAP[cid].name}.` };
            }
            nextBalances[cid] = round2(nextBalances[cid] - rawQty);
            spentPxc += rawQty * CURRENCY_MAP[cid].pxcRate;
          }
        }
        entryLabel = formatRecipe(terms.entryCost);
      }

      const won = Math.random() < mode.winChance;
      const reward = useFreeTickets && mode.freeTicketsCost !== null
        ? (won ? mode.winReward : mode.lossReward)
        : (won ? terms.winReward : terms.lossReward);
      for (const [k, qty] of Object.entries(reward)) {
        if (!qty) continue;
        nextBalances[k as CurrencyId] = round2(nextBalances[k as CurrencyId] + qty);
      }
      const rewardPxc = recipeToPxc(reward);
      const netDelta = round2(rewardPxc - spentPxc);

      const outcome: MatchOutcome = {
        id: makeId('m'),
        modeId: mode.id,
        modeName: mode.name,
        serverTier: activeServerTier,
        won,
        usedFreeTickets: usedFree,
        entryLabel,
        reward,
        rewardPxc,
        cardId,
      };

      const nextCards = {
        ...state.cards,
        [cardId]: {
          ...card,
          balancePxc: nextCardBal,
          spentTodayPxc: round2(card.spentTodayPxc + spentPxc),
          totalSpentPxc: round2(card.totalSpentPxc + spentPxc),
          usageCount: card.usageCount + 1,
        },
      };

      const entry = pushActivity({
        kind: 'match',
        title: `${mode.name} · ${won ? 'Victory' : 'Finished'}`,
        subtitle: `${activeServerTier} · ${entryLabel} → +${formatRecipe(reward)}`,
        pxcDelta: netDelta,
        badge: won ? 'WIN' : 'PLAY',
        cardId,
      });

      commit({
        ...state,
        balances: nextBalances,
        cards: nextCards,
        freeMatchTickets: nextTickets,
        matchesPlayed: state.matchesPlayed + 1,
        matchesWon: state.matchesWon + (won ? 1 : 0),
        lastMatchOutcome: outcome,
        activity: [entry, ...state.activity].slice(0, 60),
        vaultPulseNonce: state.vaultPulseNonce + 1,
      });
      return { ok: true, message: won ? `Victory in ${mode.name}!` : `Match complete.`, outcome };
    },

    clearMatchOutcome: () => commit({ ...state, lastMatchOutcome: null }),

    advanceDay: () => {
      const nextCards = { ...state.cards };
      for (const def of CARDS) {
        nextCards[def.id] = { ...nextCards[def.id], spentTodayPxc: 0 };
      }
      commit({
        ...state,
        simDay: state.simDay + 1,
        cards: nextCards,
      });
    },

    advanceMonth: () => {
      const nextMonth = state.simMonth + 1;
      const nextBalances = { ...state.balances };
      const nextCards = { ...state.cards };
      const entries: ActivityEntry[] = [];

      for (const def of CARDS) {
        const c = nextCards[def.id];
        if (def.monthlyPxc > 0 && c.subscribed) {
          if (c.balancePxc >= def.monthlyPxc) {
            nextCards[def.id] = { ...c, balancePxc: round2(c.balancePxc - def.monthlyPxc), spentTodayPxc: 0 };
            entries.push(
              pushActivity({
                kind: 'sub',
                title: `Renewed ${def.name}`,
                subtitle: `Month ${nextMonth} · Claim stipend in Cards`,
                pxcDelta: -def.monthlyPxc,
                badge: 'RENEW',
                cardId: def.id,
              })
            );
          } else if (nextBalances.PXC >= def.monthlyPxc) {
            nextBalances.PXC = round2(nextBalances.PXC - def.monthlyPxc);
            nextCards[def.id] = { ...c, spentTodayPxc: 0 };
            entries.push(
              pushActivity({
                kind: 'sub',
                title: `Renewed ${def.name}`,
                subtitle: `Billed from Vault · Claim stipend in Cards`,
                pxcDelta: -def.monthlyPxc,
                badge: 'RENEW',
                cardId: def.id,
              })
            );
          } else {
            nextCards[def.id] = { ...c, subscribed: false, spentTodayPxc: 0 };
            entries.push(
              pushActivity({
                kind: 'sub',
                title: `${def.name} Paused`,
                subtitle: `Insufficient PXC for renewal`,
                pxcDelta: 0,
                badge: 'PAUSE',
                cardId: def.id,
              })
            );
          }
        } else {
          nextCards[def.id] = { ...c, spentTodayPxc: 0 };
        }
      }

      commit({
        ...state,
        simMonth: nextMonth,
        simDay: state.simDay + 30,
        balances: nextBalances,
        cards: nextCards,
        activity: [...entries, ...state.activity].slice(0, 60),
      });
    },

    resetDemo: () => {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
      dispatch({ type: 'RESET' });
    },

    getAuroraActivity: () => {
      const jp = state.cards['jade-premier'];
      const spendNorm = Math.min(1, jp.totalSpentPxc / 450);
      const usageNorm = Math.min(1, (jp.usageCount + state.matchesPlayed) / 36);
      return Math.max(0.15, Math.min(1, spendNorm * 0.6 + usageNorm * 0.4));
    },
  };

  // Expose currencies list check for tree-shaking sanity
  void CURRENCIES;

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
};

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used inside WalletProvider');
  return ctx;
}

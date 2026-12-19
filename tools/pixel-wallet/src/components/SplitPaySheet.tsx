import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Lock, RefreshCw, X } from 'lucide-react';
import { CARDS, CARD_MAP, cardHasRight, firstCardWithRight, type CardId } from '../data/cards';
import { GARAGE_CARS, GARAGE_SKINS } from '../data/catalog';
import { CURRENCY_MAP, type CurrencyId } from '../data/currencies';
import { formatFiat, formatPxc, formatQty, getPxcUnitFiat, pxcToFiat } from '../data/regions';
import { recipeToPxc, useWallet } from '../state/walletStore';

export type SheetRequest =
  | { kind: 'topup'; cardId?: CardId }
  | { kind: 'buy-pxc' }
  | { kind: 'transfer'; from?: CardId | 'vault' }
  | { kind: 'catalog-buy'; itemKind: 'car' | 'skin'; itemId: string }
  | { kind: 'subscribe'; cardId: CardId }
  | null;

interface SplitPaySheetProps {
  request: SheetRequest;
  onClose: () => void;
  onNotify: (ok: boolean, message: string) => void;
  onOpenCards?: () => void;
}

/**
 * Dark bottom-sheet payment / top-up / transfer modal inspired by Ref #1:
 * chunky blue split slider, vertical white pill thumb, diagonal-hatched overflow zone,
 * "Use all" pill, card-rights guard, and glossy metallic-white Pay CTA.
 */
export const SplitPaySheet: React.FC<SplitPaySheetProps> = ({
  request,
  onClose,
  onNotify,
  onOpenCards,
}) => {
  const {
    state,
    region,
    activeCardDef,
    topUpCard,
    depositVaultFiat,
    transferFunds,
    buyCarOrSkin,
    subscribeCard,
    setActiveCard,
  } = useWallet();

  const [selectedCardId, setSelectedCardId] = useState<CardId>(state.activeCardId);
  const [topUpSource, setTopUpSource] = useState<'vault' | 'fiat'>('vault');
  const [sliderVal, setSliderVal] = useState(25);
  const [transferFrom, setTransferFrom] = useState<CardId | 'vault'>(state.activeCardId);
  const [transferTo, setTransferTo] = useState<CardId | 'vault'>('vault');
  const [autoConvert, setAutoConvert] = useState(true);
  const [paySubSource, setPaySubSource] = useState<CardId | 'vault'>('vault');
  const [buyCurrency, setBuyCurrency] = useState<CurrencyId>('PXC');

  useEffect(() => {
    if (!request) return;
    if (request.kind === 'topup') {
      const cid = request.cardId || state.activeCardId;
      setSelectedCardId(cid);
      setTopUpSource(state.balances.PXC >= 10 ? 'vault' : 'fiat');
      setSliderVal(Math.min(50, Math.max(5, Math.floor(state.balances.PXC * 0.4))));
    } else if (request.kind === 'buy-pxc') {
      setBuyCurrency('PXC');
      setSliderVal(50);
    } else if (request.kind === 'transfer') {
      const from = request.from || state.activeCardId;
      setTransferFrom(from);
      setTransferTo(from === 'vault' ? state.activeCardId : 'vault');
      const avail = from === 'vault' ? state.balances.PXC : state.cards[from].balancePxc;
      setSliderVal(Math.min(25, Math.max(1, Math.floor(avail * 0.5))));
    } else if (request.kind === 'catalog-buy') {
      const item =
        request.itemKind === 'car'
          ? GARAGE_CARS.find((c) => c.id === request.itemId)
          : GARAGE_SKINS.find((s) => s.id === request.itemId);
      setSelectedCardId(state.activeCardId);
      setAutoConvert(true);
      if (item) {
        const cardBal = state.cards[state.activeCardId].balancePxc;
        const pxcPart = item.price.PXC ?? 0;
        setSliderVal(Math.min(cardBal, pxcPart > 0 ? pxcPart : recipeToPxc(item.price)));
      }
    } else if (request.kind === 'subscribe') {
      setPaySubSource(state.cards[state.activeCardId].balancePxc >= CARD_MAP[request.cardId].monthlyPxc ? state.activeCardId : 'vault');
    }
  }, [request, state.activeCardId, state.balances.PXC, state.cards]);

  const unitFiat = getPxcUnitFiat(region, state.pricingMode);

  const catalogItem = useMemo(() => {
    if (!request || request.kind !== 'catalog-buy') return null;
    return request.itemKind === 'car'
      ? GARAGE_CARS.find((c) => c.id === request.itemId) || null
      : GARAGE_SKINS.find((s) => s.id === request.itemId) || null;
  }, [request]);

  if (!request) return null;

  const subscribedCards = CARDS.filter((c) => state.cards[c.id].subscribed);

  // Helper to render the iconic Ref #1 chunky blue-fill slider with hatched overflow zone
  const renderChunkySlider = (opts: {
    value: number;
    maxAvailable: number;
    trackMax: number;
    step?: number;
    onChange: (v: number) => void;
    leftLegend: string;
    showOverflow?: boolean;
    afterLabel: string;
  }) => {
    const safeTrackMax = Math.max(1, opts.trackMax);
    const clampedAvail = Math.min(safeTrackMax, Math.max(0, opts.maxAvailable));
    const clampedVal = Math.min(clampedAvail, Math.max(0, opts.value));
    const fillPct = (clampedVal / safeTrackMax) * 100;
    const overflowPct = opts.showOverflow ? Math.max(0, ((safeTrackMax - clampedAvail) / safeTrackMax) * 100) : 0;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="split-slider-wrap">
          <div className="split-track">
            <div className="split-fill" style={{ width: `${fillPct}%` }} />
            {overflowPct > 0.5 && (
              <div className="split-overflow-hatch" style={{ width: `${overflowPct}%` }} />
            )}
          </div>
          <div className="split-thumb" style={{ left: `${fillPct}%` }} />
          <input
            type="range"
            className="split-range-input"
            min={0}
            max={safeTrackMax}
            step={opts.step ?? 1}
            value={clampedVal}
            onChange={(e) => opts.onChange(Math.min(clampedAvail, Number(e.target.value)))}
            aria-label="Adjust payment amount"
          />
        </div>
        <div className="split-legend">
          <span>
            <span className="legend-dot blue" />
            {opts.leftLegend}
          </span>
          {overflowPct > 0.5 && (
            <span>
              <span className="legend-dot hatch" />
              More than your balance
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
          <span style={{ color: 'var(--text-dim)' }}>{opts.afterLabel}</span>
          <button
            type="button"
            className="pill-btn-dark"
            style={{ height: 30, padding: '0 12px', fontSize: 11.5 }}
            onClick={() => opts.onChange(Math.floor(clampedAvail * 100) / 100)}
          >
            Use all
          </button>
        </div>
      </div>
    );
  };

  let title = '';
  let body: React.ReactNode = null;
  let ctaLabel = 'Confirm';
  let ctaDisabled = false;
  let onConfirm = () => {};

  if (request.kind === 'topup') {
    const targetDef = CARD_MAP[selectedCardId];
    const targetRt = state.cards[selectedCardId];
    title = `Top up ${targetDef.name}`;
    const maxAvail = topUpSource === 'vault' ? state.balances.PXC : 500;
    const trackMax = topUpSource === 'vault' ? Math.max(200, state.balances.PXC) : 500;
    const val = Math.min(maxAvail, sliderVal);
    ctaLabel =
      topUpSource === 'fiat'
        ? `Pay ${formatFiat(pxcToFiat(val, region, state.pricingMode), region)}`
        : `Load ${formatQty(val)} PXC`;
    ctaDisabled = val <= 0 || !targetRt.subscribed || targetRt.frozen;
    onConfirm = () => {
      const res = topUpCard({ cardId: selectedCardId, pxcAmount: val, source: topUpSource });
      onNotify(res.ok, res.message);
      if (res.ok) onClose();
    };
    body = (
      <>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="segmented">
            <button
              type="button"
              className={topUpSource === 'vault' ? 'is-active' : ''}
              onClick={() => {
                setTopUpSource('vault');
                setSliderVal(Math.min(50, state.balances.PXC));
              }}
            >
              From Vault
            </button>
            <button
              type="button"
              className={topUpSource === 'fiat' ? 'is-active' : ''}
              onClick={() => {
                setTopUpSource('fiat');
                setSliderVal(50);
              }}
            >
              Buy ({region.currency})
            </button>
          </div>
          <select
            className="swap-select"
            value={selectedCardId}
            onChange={(e) => setSelectedCardId(e.target.value as CardId)}
          >
            {subscribedCards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ••{c.last4}
              </option>
            ))}
          </select>
        </div>

        <div style={{ textAlign: 'center', padding: '6px 0' }}>
          <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>
            {topUpSource === 'vault'
              ? `Vault PXC available: ${formatQty(state.balances.PXC)} PXC`
              : `${region.flag} 1 PXC = ${formatFiat(unitFiat, region)} (Fixed)`}
          </div>
          <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.03em', marginTop: 4 }}>
            {formatQty(val)} <span style={{ fontSize: 18, color: 'var(--gold)' }}>PXC</span>
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>
            ≈ {formatFiat(pxcToFiat(val, region, state.pricingMode), region)}
          </div>
        </div>

        {renderChunkySlider({
          value: val,
          maxAvailable: maxAvail,
          trackMax,
          step: 1,
          onChange: setSliderVal,
          leftLegend: `Loading ${formatQty(val)} PXC`,
          showOverflow: topUpSource === 'vault',
          afterLabel:
            topUpSource === 'vault'
              ? `${formatQty(Math.max(0, state.balances.PXC - val))} PXC left in Vault`
              : `Card balance after: ${formatQty(targetRt.balancePxc + val)} PXC`,
        })}
      </>
    );
  } else if (request.kind === 'buy-pxc') {
    const def = CURRENCY_MAP[buyCurrency];
    title = `Buy into Vault (${region.currency})`;
    const val = Math.max(def.pxcRate, sliderVal);
    const units = Math.round((val / def.pxcRate) * 100) / 100;
    ctaLabel = `Pay ${formatFiat(pxcToFiat(val, region, state.pricingMode), region)}`;
    ctaDisabled = val <= 0;
    onConfirm = () => {
      const res = depositVaultFiat(val, buyCurrency);
      onNotify(res.ok, res.message);
      if (res.ok) onClose();
    };
    body = (
      <>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <span style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
            {region.flag} {region.country} · Fixed Rate
          </span>
          <select
            className="swap-select"
            value={buyCurrency}
            onChange={(e) => {
              const cid = e.target.value as CurrencyId;
              setBuyCurrency(cid);
              setSliderVal(Math.max(CURRENCY_MAP[cid].pxcRate, 100));
            }}
          >
            {(['PXC', 'CPM', 'SVM', 'JDC', 'JDX', 'AMB', 'JDE', 'PTM', 'GDM'] as CurrencyId[]).map((cid) => (
              <option key={cid} value={cid}>
                {CURRENCY_MAP[cid].name} ({CURRENCY_MAP[cid].pxcRate} PXC)
              </option>
            ))}
          </select>
        </div>

        <div style={{ textAlign: 'center', padding: '6px 0' }}>
          <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.03em' }}>
            +{formatQty(units)} <span style={{ fontSize: 18, color: def.color }}>{buyCurrency}</span>
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-dim)' }}>
            {formatPxc(val)} · {formatFiat(pxcToFiat(val, region, state.pricingMode), region)}
          </div>
        </div>

        {renderChunkySlider({
          value: val,
          maxAvailable: 1000,
          trackMax: 1000,
          step: def.pxcRate,
          onChange: setSliderVal,
          leftLegend: `Minting ${formatQty(units)} ${buyCurrency}`,
          afterLabel: `1 ${buyCurrency} = ${formatFiat(pxcToFiat(def.pxcRate, region, state.pricingMode), region)}`,
        })}
      </>
    );
  } else if (request.kind === 'transfer') {
    title = 'Instant Transfer';
    const maxAvail = transferFrom === 'vault' ? state.balances.PXC : state.cards[transferFrom].balancePxc;
    const val = Math.min(maxAvail, sliderVal);
    ctaLabel = `Transfer ${formatQty(val)} PXC`;
    ctaDisabled = val <= 0 || transferFrom === transferTo;
    onConfirm = () => {
      const res = transferFunds({ from: transferFrom, to: transferTo, pxcAmount: val });
      onNotify(res.ok, res.message);
      if (res.ok) onClose();
    };
    const accountOptions: { value: CardId | 'vault'; label: string }[] = [
      { value: 'vault', label: `Vault PXC (${formatQty(state.balances.PXC)})` },
      ...subscribedCards.map((c) => ({
        value: c.id as CardId | 'vault',
        label: `${c.name} (${formatQty(state.cards[c.id].balancePxc)})`,
      })),
    ];
    body = (
      <>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>From</span>
            <select
              className="swap-select"
              value={transferFrom}
              onChange={(e) => setTransferFrom(e.target.value as CardId | 'vault')}
            >
              {accountOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>To</span>
            <select
              className="swap-select"
              value={transferTo}
              onChange={(e) => setTransferTo(e.target.value as CardId | 'vault')}
            >
              {accountOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ textAlign: 'center', padding: '6px 0' }}>
          <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.03em' }}>
            {formatQty(val)} <span style={{ fontSize: 18, color: 'var(--gold)' }}>PXC</span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
            0% fee · Instant · ≈ {formatFiat(pxcToFiat(val, region, state.pricingMode), region)}
          </div>
        </div>

        {renderChunkySlider({
          value: val,
          maxAvailable: maxAvail,
          trackMax: Math.max(100, maxAvail * 1.25),
          step: 1,
          onChange: setSliderVal,
          leftLegend: `Moving ${formatQty(val)} PXC`,
          showOverflow: true,
          afterLabel: `${formatQty(Math.max(0, maxAvail - val))} PXC left in source`,
        })}
      </>
    );
  } else if (request.kind === 'catalog-buy' && catalogItem) {
    title = `Pay for ${catalogItem.name}`;
    const cardRt = state.cards[selectedCardId];
    const cardDef = CARD_MAP[selectedCardId];
    const hasRight = cardRt.subscribed && cardHasRight(selectedCardId, catalogItem.requiredRight);
    const minNeededCard = firstCardWithRight(catalogItem.requiredRight);
    const totalPxc = recipeToPxc(catalogItem.price);

    // Compute exact direct PXC + any missing non-PXC mint/gem auto-convert cost
    const recipeEntries = Object.entries(catalogItem.price).filter(([, v]) => (v ?? 0) > 0) as [CurrencyId, number][];
    const directPxc = catalogItem.price.PXC ?? 0;
    let shortagePxc = 0;
    const missingLabels: string[] = [];
    for (const [cid, qty] of recipeEntries) {
      if (cid === 'PXC') continue;
      const have = state.balances[cid];
      if (have < qty) {
        const diff = qty - have;
        missingLabels.push(`${formatQty(diff)} ${cid}`);
        shortagePxc += diff * CURRENCY_MAP[cid].pxcRate * (1 + cardDef.swapFeePct);
      }
    }
    shortagePxc = Math.round(shortagePxc * 100) / 100;
    const totalPxcToCover = Math.round((directPxc + (autoConvert ? shortagePxc : 0)) * 100) / 100;
    const cardPxcUsed = Math.min(cardRt.balancePxc, totalPxcToCover, sliderVal);
    const vaultPxcUsed = Math.round(Math.max(0, totalPxcToCover - cardPxcUsed) * 100) / 100;
    const enoughVaultPxc = state.balances.PXC + 1e-6 >= vaultPxcUsed;
    const missingBlocked = missingLabels.length > 0 && !autoConvert;

    ctaLabel = !hasRight
      ? `Requires ${minNeededCard.name}`
      : `Pay ${formatPxc(totalPxc)} (${formatFiat(pxcToFiat(totalPxc, region, state.pricingMode), region)})`;
    ctaDisabled = !hasRight || cardRt.frozen || missingBlocked || !enoughVaultPxc;

    onConfirm = () => {
      const res = buyCarOrSkin({
        kind: request.itemKind,
        itemId: catalogItem.id,
        cardId: selectedCardId,
        cardPxcUsed,
        autoConvertShortage: autoConvert,
      });
      onNotify(res.ok, res.message);
      if (res.ok) onClose();
    };

    body = (
      <>
        {/* Card picker + purchasing rights check */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>Authorizing card</span>
            <select
              className="swap-select"
              value={selectedCardId}
              onChange={(e) => {
                const cid = e.target.value as CardId;
                setSelectedCardId(cid);
                setActiveCard(cid);
                setSliderVal(Math.min(state.cards[cid].balancePxc, totalPxcToCover));
              }}
            >
              {CARDS.map((c) => {
                const ok = state.cards[c.id].subscribed && cardHasRight(c.id, catalogItem.requiredRight);
                return (
                  <option key={c.id} value={c.id}>
                    {ok ? '✓ ' : '🔒 '}
                    {c.name} ({formatQty(state.cards[c.id].balancePxc)} PXC)
                  </option>
                );
              })}
            </select>
          </div>
          {!hasRight && (
            <div
              className="tag bad"
              style={{
                padding: '9px 12px',
                borderRadius: 14,
                fontSize: 11.5,
                justifyContent: 'space-between',
                width: '100%',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Lock size={14} />
                {cardDef.name} cannot buy this tier. Needs {minNeededCard.name}.
              </span>
              {onOpenCards && (
                <button
                  type="button"
                  style={{ textDecoration: 'underline', fontWeight: 800, color: '#fff' }}
                  onClick={() => {
                    setActiveCard(minNeededCard.id);
                    onClose();
                    onOpenCards();
                  }}
                >
                  View card
                </button>
              )}
            </div>
          )}
        </div>

        {/* Exact multi-currency price recipe */}
        <div className="panel-card" style={{ padding: 12, gap: 8 }}>
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)', fontWeight: 600 }}>
            Required multi-currency recipe
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {recipeEntries.map(([cid, qty]) => {
              const have = cid === 'PXC' ? state.balances.PXC + cardRt.balancePxc : state.balances[cid];
              const ok = have + 1e-6 >= qty;
              return (
                <span key={cid} className={`tag ${ok ? 'ok' : 'warn'}`} style={{ fontSize: 11.5, padding: '5px 10px' }}>
                  {ok ? <Check size={12} /> : <AlertTriangle size={12} />}
                  {qty} {cid} (have {formatQty(have)})
                </span>
              );
            })}
          </div>
          {missingLabels.length > 0 && (
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 11.5,
                color: 'var(--text-dim)',
                paddingTop: 4,
                cursor: 'pointer',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <RefreshCw size={12} />
                Auto-convert {missingLabels.join(', ')} (+{shortagePxc} PXC)
              </span>
              <input
                type="checkbox"
                checked={autoConvert}
                onChange={(e) => setAutoConvert(e.target.checked)}
              />
            </label>
          )}
        </div>

        {/* Ref #1 Pay-with-card-balance chunky split slider */}
        {totalPxcToCover > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>
              Split PXC portion ({formatQty(totalPxcToCover)} PXC) · Card balance:{' '}
              <strong style={{ color: '#fff' }}>{formatQty(cardRt.balancePxc)} PXC</strong>
            </div>
            {renderChunkySlider({
              value: cardPxcUsed,
              maxAvailable: cardRt.balancePxc,
              trackMax: Math.max(totalPxcToCover, cardRt.balancePxc * 1.15),
              step: 0.5,
              onChange: setSliderVal,
              leftLegend: `Card: ${formatQty(cardPxcUsed)} PXC`,
              showOverflow: cardRt.balancePxc < totalPxcToCover,
              afterLabel:
                vaultPxcUsed > 0
                  ? `Vault PXC covers ${formatQty(vaultPxcUsed)} PXC${enoughVaultPxc ? '' : ' (short!)'}`
                  : `${formatQty(Math.max(0, cardRt.balancePxc - cardPxcUsed))} PXC left on card`,
            })}
          </div>
        )}

        {cardDef.cashbackPct > 0 && hasRight && (
          <div style={{ fontSize: 11.5, color: 'var(--jade)', textAlign: 'center', fontWeight: 600 }}>
            +{formatQty(totalPxc * cardDef.cashbackPct)} PXC cashback ({cardDef.cashbackPct * 100}%) to {cardDef.name}
          </div>
        )}
      </>
    );
  } else if (request.kind === 'subscribe') {
    const def = CARD_MAP[request.cardId];
    title = `Activate ${def.name}`;
    const cost = def.monthlyPxc;
    const avail = paySubSource === 'vault' ? state.balances.PXC : state.cards[paySubSource].balancePxc;
    ctaLabel = `Subscribe · ${cost} PXC (${formatFiat(pxcToFiat(cost, region, state.pricingMode), region)}/mo)`;
    ctaDisabled = avail + 1e-6 < cost;
    onConfirm = () => {
      const res = subscribeCard({ cardId: def.id, payFromCardId: paySubSource });
      onNotify(res.ok, res.message);
      if (res.ok) onClose();
    };
    body = (
      <>
        <div className="panel-card" style={{ padding: 14, gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 16 }}>{def.name}</div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>{def.subtitle}</div>
            </div>
            <span className="tag gold">{cost} PXC / mo</span>
          </div>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 12, color: 'var(--text-dim)', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {def.perks.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>Pay first month from</span>
          <select
            className="swap-select"
            value={paySubSource}
            onChange={(e) => setPaySubSource(e.target.value as CardId | 'vault')}
          >
            <option value="vault">Vault PXC ({formatQty(state.balances.PXC)})</option>
            {subscribedCards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({formatQty(state.cards[c.id].balancePxc)})
              </option>
            ))}
          </select>
        </div>
      </>
    );
  }

  // Silence unused activeCardDef warning
  void activeCardDef;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="split-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, letterSpacing: '-0.02em' }}>{title}</h3>
          <button type="button" className="icon-circle" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        {body}
        <button type="button" className="cta-pay-white" disabled={ctaDisabled} onClick={onConfirm}>
          {ctaLabel}
        </button>
      </div>
    </div>
  );
};

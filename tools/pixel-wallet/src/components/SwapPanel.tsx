import React, { useState } from 'react';
import { ArrowDownUp, Globe, Lock, ShieldCheck } from 'lucide-react';
import { CARDS } from '../data/cards';
import {
  CURRENCIES,
  CURRENCY_MAP,
  convertFixedAmount,
  type CurrencyId,
} from '../data/currencies';
import { formatFiat, formatQty, pxcToFiat } from '../data/regions';
import { currencyRequiredRight, useWallet } from '../state/walletStore';
import { CurrencyIcon } from './CurrencyIcon';

interface SwapPanelProps {
  from: CurrencyId;
  to: CurrencyId;
  onChangeFrom: (id: CurrencyId) => void;
  onChangeTo: (id: CurrencyId) => void;
  onOpenRegions: () => void;
  onInspectCurrency: (id: CurrencyId) => void;
  onNotify: (ok: boolean, msg: string) => void;
}

export const SwapPanel: React.FC<SwapPanelProps> = ({
  from,
  to,
  onChangeFrom,
  onChangeTo,
  onOpenRegions,
  onInspectCurrency,
  onNotify,
}) => {
  const { state, region, bestSwapFeePct, swapCurrency } = useWallet();
  const [amountStr, setAmountStr] = useState('10');
  const [subTab, setSubTab] = useState<'swap' | 'rates'>('swap');

  const amount = Math.max(0, Number(amountStr) || 0);
  const haveFrom = state.balances[from] || 0;
  const { netOut, feePxc, rate } = convertFixedAmount(from, to, amount, bestSwapFeePct);
  const fromDef = CURRENCY_MAP[from];
  const toDef = CURRENCY_MAP[to];

  // Check if any subscribed card allows acquiring `to` currency
  const reqRight = currencyRequiredRight(to);
  const hasRight =
    !reqRight || CARDS.some((c) => state.cards[c.id].subscribed && c.rights.includes(reqRight));
  const neededCard = reqRight ? CARDS.find((c) => c.rights.includes(reqRight)) : null;

  const handleFlip = () => {
    const prev = from;
    onChangeFrom(to);
    onChangeTo(prev);
  };

  const handleSwap = () => {
    const res = swapCurrency({ from, to, amount });
    onNotify(res.ok, res.message);
  };

  const canSwap = amount > 0 && from !== to && haveFrom + 1e-6 >= amount && hasRight && netOut > 0;

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>Fixed Exchange</h2>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 2 }}>
            Instant crypto-style conversion · Locked prices
          </div>
        </div>
        <div className="segmented">
          <button type="button" className={subTab === 'swap' ? 'is-active' : ''} onClick={() => setSubTab('swap')}>
            Swap
          </button>
          <button type="button" className={subTab === 'rates' ? 'is-active' : ''} onClick={() => setSubTab('rates')}>
            Rates
          </button>
        </div>
      </div>

      {subTab === 'swap' ? (
        <div className="panel-card" style={{ gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="tag ok">
              <ShieldCheck size={11} /> Fixed Peg · 0% Slippage
            </span>
            <span className="tag">{bestSwapFeePct === 0 ? '0% Fee (Sub)' : `${bestSwapFeePct * 100}% Fee`}</span>
          </div>

          {/* FROM box */}
          <div className="swap-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-dim)' }}>
              <span>You convert</span>
              <span>Balance: {formatQty(haveFrom)} {from}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input
                type="number"
                className="swap-input"
                min={0}
                step="any"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                aria-label="Amount to convert"
              />
              <select
                className="swap-select"
                value={from}
                onChange={(e) => {
                  const next = e.target.value as CurrencyId;
                  if (next === to) onChangeTo(from);
                  onChangeFrom(next);
                }}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} · {c.shortName}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                ≈ {formatFiat(pxcToFiat(amount * fromDef.pxcRate, region, state.pricingMode), region)}
              </span>
              <div style={{ display: 'flex', gap: 5 }}>
                {[0.25, 0.5, 1].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    className="tag"
                    style={{ cursor: 'pointer' }}
                    onClick={() => setAmountStr(String(Math.floor(haveFrom * pct * 100) / 100))}
                  >
                    {pct === 1 ? 'MAX' : `${pct * 100}%`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button type="button" className="swap-flip-btn" onClick={handleFlip} aria-label="Reverse conversion pair">
            <ArrowDownUp size={16} />
          </button>

          {/* TO box */}
          <div className="swap-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-dim)' }}>
              <span>You receive (exact)</span>
              <span>Balance: {formatQty(state.balances[to] || 0)} {to}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="swap-input" style={{ color: 'var(--jade)' }}>
                {formatQty(netOut, 4)}
              </div>
              <select
                className="swap-select"
                value={to}
                onChange={(e) => {
                  const next = e.target.value as CurrencyId;
                  if (next === from) onChangeFrom(to);
                  onChangeTo(next);
                }}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} · {c.shortName}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              ≈ {formatFiat(pxcToFiat(netOut * toDef.pxcRate, region, state.pricingMode), region)}
            </div>
          </div>

          {/* Fixed rate summary */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, color: 'var(--text-dim)', padding: '2px 4px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Locked rate</span>
              <span style={{ fontFamily: 'var(--font-mono)', color: '#fff' }}>
                1 {from} = {formatQty(rate, 4)} {to}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Fee ({bestSwapFeePct * 100}%)</span>
              <span>{feePxc > 0 ? `${formatQty(feePxc)} PXC` : 'Free'}</span>
            </div>
          </div>

          {!hasRight && neededCard && (
            <div className="tag bad" style={{ padding: '8px 12px', borderRadius: 12, fontSize: 11.5 }}>
              <Lock size={13} /> Needs {neededCard.name} card to acquire {toDef.name}.
            </div>
          )}

          <button type="button" className="cta-pay-white" disabled={!canSwap} onClick={handleSwap}>
            {!hasRight
              ? `Locked · Need ${neededCard?.name}`
              : haveFrom + 1e-6 < amount
                ? `Insufficient ${from}`
                : `Convert ${formatQty(amount)} ${from} → ${formatQty(netOut, 3)} ${to}`}
          </button>
        </div>
      ) : (
        <div className="panel-card" style={{ gap: 8 }}>
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
            All {CURRENCIES.length} currencies convert at fixed ratios anchored to <strong>1 Pixel Coin</strong> ({region.flag}{' '}
            {formatFiat(pxcToFiat(1, region, state.pricingMode), region)}). Click any row to inspect in 3D.
          </div>
          <div className="row-list">
            {CURRENCIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className="asset-row"
                onClick={() => onInspectCurrency(c.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <CurrencyIcon id={c.id} size={34} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>{c.name}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{c.grade}</div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--gold)' }}>
                    {c.pxcRate} PXC
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                    {formatFiat(pxcToFiat(c.pxcRate, region, state.pricingMode), region)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Global 24-country pricing table button */}
      <button
        type="button"
        className="asset-row"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)', padding: '12px 14px' }}
        onClick={onOpenRegions}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Globe size={18} color="#60a5fa" />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700 }}>Global Regional Pricing (24 Countries)</div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
              Active: {region.flag} {region.country} · 1 PXC = {formatFiat(pxcToFiat(1, region, state.pricingMode), region)}
            </div>
          </div>
        </div>
        <span className="tag">Compare ›</span>
      </button>
    </>
  );
};

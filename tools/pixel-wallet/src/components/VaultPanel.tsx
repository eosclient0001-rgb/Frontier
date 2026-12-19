import React, { useState } from 'react';
import { ArrowLeftRight, Box, Eye, Plus } from 'lucide-react';
import {
  CURRENCIES,
  breakdownVaultHolding,
  totalVaultPhysicalCounts,
  type CurrencyId,
} from '../data/currencies';
import { formatFiat, formatPxc, formatQty, pxcToFiat } from '../data/regions';
import { useWallet } from '../state/walletStore';
import { CurrencyIcon } from './CurrencyIcon';
import type { SheetRequest } from './SplitPaySheet';

interface VaultPanelProps {
  focusCurrency: CurrencyId | null;
  onFocusCurrency: (id: CurrencyId | null) => void;
  onInspectCurrency: (id: CurrencyId, asBar?: boolean) => void;
  onOpenSwapWith: (from: CurrencyId) => void;
  onOpenSheet: (req: SheetRequest) => void;
}

export const VaultPanel: React.FC<VaultPanelProps> = ({
  focusCurrency,
  onFocusCurrency,
  onInspectCurrency,
  onOpenSwapWith,
  onOpenSheet,
}) => {
  const { state, region, vaultTotalPxc } = useWallet();
  const [filter, setFilter] = useState<'all' | 'mint' | 'gem'>('all');
  const counts = totalVaultPhysicalCounts(state.balances);

  const visible = CURRENCIES.filter((c) => {
    if (filter === 'all') return true;
    if (filter === 'mint') return c.category === 'mint' || c.category === 'base';
    return c.category === 'gem';
  });

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>3D Physical Vault</h2>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 2 }}>
            {formatPxc(vaultTotalPxc, state.privacyMasked)} ·{' '}
            {formatFiat(pxcToFiat(vaultTotalPxc, region, state.pricingMode), region, state.privacyMasked)}
          </div>
        </div>
        <button
          type="button"
          className="pill-btn-white"
          style={{ height: 34, padding: '0 13px', fontSize: 12 }}
          onClick={() => onOpenSheet({ kind: 'buy-pxc' })}
        >
          <Plus size={14} /> Add
        </button>
      </div>

      {/* Physical piece counts (Bars / Coins / Hex Tokens / Gems) */}
      <div className="stat-strip">
        <div className="stat-box">
          <div className="stat-box-val" style={{ color: 'var(--gold)' }}>{counts.bars}</div>
          <div className="stat-box-lbl">Foil Bars</div>
        </div>
        <div className="stat-box">
          <div className="stat-box-val">{counts.coins}</div>
          <div className="stat-box-lbl">Coins</div>
        </div>
        <div className="stat-box">
          <div className="stat-box-val" style={{ color: '#e5a089' }}>{counts.tokens}</div>
          <div className="stat-box-lbl">Hex Tokens</div>
        </div>
        <div className="stat-box">
          <div className="stat-box-val" style={{ color: 'var(--jade)' }}>{counts.gems}</div>
          <div className="stat-box-lbl">Gems</div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div className="segmented">
          <button type="button" className={filter === 'all' ? 'is-active' : ''} onClick={() => setFilter('all')}>
            All ({CURRENCIES.length})
          </button>
          <button type="button" className={filter === 'mint' ? 'is-active' : ''} onClick={() => setFilter('mint')}>
            Mints &amp; Bars
          </button>
          <button type="button" className={filter === 'gem' ? 'is-active' : ''} onClick={() => setFilter('gem')}>
            Gemstones
          </button>
        </div>
        {focusCurrency && (
          <button type="button" className="section-link" onClick={() => onFocusCurrency(null)}>
            Full table
          </button>
        )}
      </div>

      <div className="row-list">
        {visible.map((c) => {
          const qty = state.balances[c.id] || 0;
          const bd = breakdownVaultHolding(c.id, qty);
          const pxcVal = qty * c.pxcRate;
          const isFocused = focusCurrency === c.id;
          return (
            <div
              key={c.id}
              className={`asset-row ${isFocused ? 'is-selected' : ''}`}
              style={{ flexDirection: 'column', alignItems: 'stretch', gap: 9, padding: 12 }}
              onClick={() => onFocusCurrency(c.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onFocusCurrency(c.id);
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                  <CurrencyIcon id={c.id} size={40} />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 13.5, fontWeight: 700 }}>{c.name}</span>
                      <span className="tag" style={{ fontFamily: 'var(--font-mono)' }}>{c.id}</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 1 }}>
                      {bd.summary} · Fixed {c.pxcRate} PXC ea
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                    {state.privacyMasked ? '•••' : formatQty(qty)}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                    {formatFiat(pxcToFiat(pxcVal, region, state.pricingMode), region, state.privacyMasked)}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }} onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="pill-btn-dark"
                  style={{ height: 28, padding: '0 10px', fontSize: 11 }}
                  onClick={() => onInspectCurrency(c.id, false)}
                >
                  <Eye size={12} /> Inspect {c.unitForm === 'token' ? 'Hex' : c.unitForm === 'gem' ? 'Gem' : 'Coin'}
                </button>
                {c.barBundleSize && (
                  <button
                    type="button"
                    className="pill-btn-dark"
                    style={{ height: 28, padding: '0 10px', fontSize: 11, borderColor: 'rgba(229,185,76,0.3)', color: '#f6d883' }}
                    onClick={() => onInspectCurrency(c.id, true)}
                  >
                    <Box size={12} /> Inspect {c.barLabel?.split(' ').pop() || 'Bar'} ({bd.bars})
                  </button>
                )}
                <button
                  type="button"
                  className="pill-btn-dark"
                  style={{ height: 28, padding: '0 10px', fontSize: 11, marginLeft: 'auto' }}
                  onClick={() => onOpenSwapWith(c.id)}
                >
                  <ArrowLeftRight size={11} /> Swap
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};

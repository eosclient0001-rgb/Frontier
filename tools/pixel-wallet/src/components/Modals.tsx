import React, { useMemo, useState } from 'react';
import { Calendar, Check, FastForward, RotateCcw, X } from 'lucide-react';
import {
  FX_BENCHMARK_DATE,
  REGIONS,
  formatFiat,
  formatPxc,
  getPxcUnitFiat,
  parityIndexVsUs,
} from '../data/regions';
import { useWallet } from '../state/walletStore';

/* ---------- 24-COUNTRY REGIONAL PRICING MODAL ---------- */
export const RegionModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { state, setRegionCode, setPricingMode } = useWallet();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return REGIONS;
    return REGIONS.filter(
      (r) =>
        r.country.toLowerCase().includes(q) ||
        r.currency.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q)
    );
  }, [query]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Select region">
      <div className="split-sheet wide" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>International Pricing (1 Pixel Coin)</h3>
            <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 2 }}>
              Calibrated to {FX_BENCHMARK_DATE} local-market purchasing parity &amp; FX benchmarks
            </div>
          </div>
          <button type="button" className="icon-circle" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <input
            type="text"
            className="search-input"
            style={{ flex: 1, minWidth: 180 }}
            placeholder="Search country or currency (e.g. South Africa, ZAR, JPY)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="segmented">
            <button
              type="button"
              className={state.pricingMode === 'parity' ? 'is-active' : ''}
              onClick={() => setPricingMode('parity')}
            >
              Local Parity
            </button>
            <button
              type="button"
              className={state.pricingMode === 'fx' ? 'is-active' : ''}
              onClick={() => setPricingMode('fx')}
            >
              USD Spot FX
            </button>
          </div>
        </div>

        <div style={{ maxHeight: 400, overflowY: 'auto', borderRadius: 16, border: '1px solid var(--border)' }}>
          <table className="region-table">
            <thead>
              <tr>
                <th>Country</th>
                <th>1 PXC Local</th>
                <th>100 PXC</th>
                <th>USD Eq.</th>
                <th>Parity vs US</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const active = r.code === state.regionCode;
                const unit = getPxcUnitFiat(r, state.pricingMode);
                const usdEq = (unit / r.perUsdFx).toFixed(2);
                const idx = parityIndexVsUs(r);
                return (
                  <tr
                    key={r.code}
                    className={active ? 'is-active' : ''}
                    onClick={() => {
                      setRegionCode(r.code);
                      onClose();
                    }}
                  >
                    <td>
                      <span style={{ marginRight: 7 }}>{r.flag}</span>
                      <strong>{r.country}</strong>{' '}
                      <span style={{ color: 'var(--text-muted)', fontSize: 10.5 }}>{r.currency}</span>
                      {active && <Check size={12} color="#22d38a" style={{ marginLeft: 6, verticalAlign: -1 }} />}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--gold)' }}>
                      {formatFiat(unit, r)}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-dim)' }}>
                      {formatFiat(unit * 100, r)}
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-dim)' }}>${usdEq}</td>
                    <td>
                      <span className={`tag ${idx < 75 ? 'ok' : idx > 115 ? 'warn' : ''}`}>{idx}%</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ---------- SETTINGS & TIME-SIMULATOR MODAL ---------- */
export const SettingsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onNotify: (ok: boolean, msg: string) => void;
}> = ({ open, onClose, onNotify }) => {
  const {
    state,
    region,
    setPricingMode,
    togglePrivacy,
    setAuraIntensity,
    advanceDay,
    advanceMonth,
    resetDemo,
  } = useWallet();

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Settings">
      <div className="split-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Wallet Settings</h3>
          <button type="button" className="icon-circle" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="panel-card" style={{ gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>Pricing Calculation</div>
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                {region.flag} {region.country} · Local parity vs raw USD FX
              </div>
            </div>
            <div className="segmented">
              <button
                type="button"
                className={state.pricingMode === 'parity' ? 'is-active' : ''}
                onClick={() => setPricingMode('parity')}
              >
                Parity
              </button>
              <button
                type="button"
                className={state.pricingMode === 'fx' ? 'is-active' : ''}
                onClick={() => setPricingMode('fx')}
              >
                FX
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>Hide Balances</div>
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>Mask values across Wallet &amp; Vault</div>
            </div>
            <input type="checkbox" checked={state.privacyMasked} onChange={togglePrivacy} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
              <span style={{ fontWeight: 600 }}>Card Sheen &amp; Jade Glow</span>
              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-dim)' }}>
                {Math.round(state.auraIntensity * 100)}%
              </span>
            </div>
            <input
              type="range"
              className="clean-range"
              min={0.3}
              max={1.45}
              step={0.05}
              value={state.auraIntensity}
              onChange={(e) => setAuraIntensity(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="panel-card" style={{ gap: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>Demo Sandbox Controls</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
            Currently on <strong>Month {state.simMonth}, Day {state.simDay}</strong>. Fast-forward to test daily 3 free matches, daily card limits, and monthly subscription renewals.
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              type="button"
              className="pill-btn-dark"
              onClick={() => {
                advanceDay();
                onNotify(true, `Advanced to Day ${state.simDay + 1}. Daily 3 free matches ready!`);
              }}
            >
              <Calendar size={14} /> Next Day
            </button>
            <button
              type="button"
              className="pill-btn-dark"
              onClick={() => {
                advanceMonth();
                onNotify(true, `Advanced to Month ${state.simMonth + 1}. Subscriptions renewed!`);
              }}
            >
              <FastForward size={14} /> Next Month
            </button>
          </div>
          <button
            type="button"
            className="pill-btn-dark"
            style={{ color: '#fda4af', borderColor: 'rgba(244,63,94,0.32)' }}
            onClick={() => {
              resetDemo();
              onNotify(true, 'Demo wallet restored to starting vault.');
              onClose();
            }}
          >
            <RotateCcw size={14} /> Reset Demo Wallet
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------- FULL ACTIVITY LEDGER MODAL ---------- */
export const ActivityModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { state } = useWallet();
  const [filter, setFilter] = useState<'all' | 'income' | 'outcome' | 'swap'>('all');

  if (!open) return null;

  const list = state.activity.filter((a) => {
    if (filter === 'all') return true;
    if (filter === 'income') return a.pxcDelta > 0;
    if (filter === 'outcome') return a.pxcDelta < 0;
    return a.kind === 'swap' || a.kind === 'transfer';
  });

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Activity ledger">
      <div className="split-sheet wide" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Activity Ledger</h3>
          <button type="button" className="icon-circle" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="segmented" style={{ alignSelf: 'flex-start' }}>
          {(['all', 'income', 'outcome', 'swap'] as const).map((f) => (
            <button
              key={f}
              type="button"
              className={filter === f ? 'is-active' : ''}
              onClick={() => setFilter(f)}
              style={{ textTransform: 'capitalize' }}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="row-list" style={{ maxHeight: 420, overflowY: 'auto' }}>
          {list.map((a) => (
            <div key={a.id} className="asset-row" style={{ cursor: 'default' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 700 }}>{a.title}</span>
                  <span className="tag">{a.badge}</span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                  {a.subtitle} · {a.timestamp}
                </div>
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: a.pxcDelta > 0 ? 'var(--jade)' : a.pxcDelta < 0 ? '#f8fafc' : 'var(--text-dim)',
                }}
              >
                {a.pxcDelta > 0 ? '+' : ''}
                {a.pxcDelta === 0 ? '—' : formatPxc(a.pxcDelta, state.privacyMasked)}
              </div>
            </div>
          ))}
          {list.length === 0 && (
            <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
              No matching transactions yet.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

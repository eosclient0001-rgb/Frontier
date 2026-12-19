import React from 'react';
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowUp,
  ArrowUpRight,
  ChevronRight,
  ChevronUp,
  Eye,
  EyeOff,
  Flame,
  Plus,
  Sparkles,
  Ticket,
} from 'lucide-react';
import { ALL_PURCHASE_RIGHTS, CARDS } from '../data/cards';
import { BASE_DAILY_FREE_MATCHES } from '../data/catalog';
import { CURRENCY_MAP, breakdownVaultHolding, type CurrencyId } from '../data/currencies';
import {
  formatFiat,
  formatPxc,
  formatQty,
  getPxcUnitFiat,
  pxcToFiat,
  splitFiatParts,
} from '../data/regions';
import { useWallet, type AppTab } from '../state/walletStore';
import { CurrencyIcon } from './CurrencyIcon';
import type { SheetRequest } from './SplitPaySheet';

interface WalletHomePanelProps {
  onOpenSheet: (req: SheetRequest) => void;
  onNavigate: (tab: AppTab) => void;
  onOpenActivity: () => void;
  onInspectCurrency: (id: CurrencyId) => void;
  onNotify: (ok: boolean, msg: string) => void;
}

export const WalletHomePanel: React.FC<WalletHomePanelProps> = ({
  onOpenSheet,
  onNavigate,
  onOpenActivity,
  onInspectCurrency,
  onNotify,
}) => {
  const {
    state,
    region,
    activeCard,
    activeCardDef,
    netWorthPxc,
    incomePxc,
    outcomePxc,
    canClaimDaily,
    bonusDailyMatches,
    togglePrivacy,
    setActiveCard,
    claimDailyLogin,
  } = useWallet();

  const totalFiat = pxcToFiat(netWorthPxc, region, state.pricingMode);
  const parts = splitFiatParts(totalFiat, region, state.privacyMasked);
  const unitFiat = getPxcUnitFiat(region, state.pricingMode);

  // Ref #13 glowing card-sleeve gradient tuned to active card finish
  const sleeveStyle = (() => {
    switch (activeCard.finish) {
      case 'ember-glass':
        return {
          '--sleeve-bg': 'linear-gradient(180deg, #ff962e 0%, #f04f0f 100%)',
          '--sleeve-glow': 'rgba(255, 110, 28, 0.56)',
        } as React.CSSProperties;
      case 'jade-aurora':
      case 'jade-stone':
        return {
          '--sleeve-bg': 'linear-gradient(180deg, #16c97c 0%, #096b4e 100%)',
          '--sleeve-glow': 'rgba(20, 224, 138, 0.34)',
        } as React.CSSProperties;
      case 'carbon-weave':
      case 'carbon-forge':
        return {
          '--sleeve-bg': 'linear-gradient(180deg, #323846 0%, #161922 100%)',
          '--sleeve-glow': 'rgba(148, 163, 184, 0.22)',
        } as React.CSSProperties;
      case 'tungsten-brushed':
      case 'tungsten-dlc':
        return {
          '--sleeve-bg': 'linear-gradient(180deg, #565e6d 0%, #242832 100%)',
          '--sleeve-glow': 'rgba(203, 213, 225, 0.26)',
        } as React.CSSProperties;
      case 'aurum-gold':
      case 'metal-gold':
        return {
          '--sleeve-bg': 'linear-gradient(180deg, #f0c95c 0%, #a87612 100%)',
          '--sleeve-glow': 'rgba(229, 185, 76, 0.42)',
        } as React.CSSProperties;
      case 'metal-rose':
        return {
          '--sleeve-bg': 'linear-gradient(180deg, #dfa792 0%, #8f5644 100%)',
          '--sleeve-glow': 'rgba(216, 150, 126, 0.38)',
        } as React.CSSProperties;
      case 'apex-monolith':
        return {
          '--sleeve-bg': 'linear-gradient(180deg, #323640 0%, #111216 100%)',
          '--sleeve-glow': 'rgba(226, 232, 240, 0.25)',
        } as React.CSSProperties;
      default:
        return {
          '--sleeve-bg': 'linear-gradient(180deg, #3b4252 0%, #181b22 100%)',
          '--sleeve-glow': 'rgba(120, 135, 165, 0.28)',
        } as React.CSSProperties;
    }
  })();

  const cycleNextCard = () => {
    const idx = CARDS.findIndex((c) => c.id === activeCardDef.id);
    const next = CARDS[(idx + 1) % CARDS.length];
    setActiveCard(next.id);
  };

  const featuredIds: CurrencyId[] = ['PXC', 'JDC', 'JDX', 'GDM'];
  const topHoldings = featuredIds.map((id) => CURRENCY_MAP[id]);

  return (
    <>
      {/* Ref #2: Hero obsidian balance with dimmed fractional decimals & eye toggle */}
      <section className="balance-block">
        <div className="balance-label-row">
          <span>Total Wallet &amp; Vault</span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Day {state.simDay} · {state.pricingMode === 'parity' ? 'Regional Parity' : 'USD FX'}
          </span>
        </div>

        <div className="balance-amount-row">
          <div className="balance-numeral">
            {parts.prefix}
            {parts.whole}
            {parts.frac && <span className="frac">{parts.frac}</span>}
            {parts.suffix && <span className="frac" style={{ fontSize: 24 }}>{parts.suffix}</span>}
          </div>
          <button
            type="button"
            className="icon-circle"
            onClick={togglePrivacy}
            aria-label={state.privacyMasked ? 'Show balances' : 'Hide balances'}
          >
            {state.privacyMasked ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        <div className="balance-sub-row">
          <span className="pxc-chip">{formatPxc(netWorthPxc, state.privacyMasked)}</span>
          <span>
            1 PXC = <strong style={{ color: '#fff' }}>{formatFiat(unitFiat, region)}</strong>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--jade)', fontWeight: 600 }}>
            <Ticket size={12} /> {state.freeMatchTickets} free
          </span>
        </div>

        {/* Clean non-overlapping 3 circular actions + concise labels */}
        <div className="kiss-actions-row">
          <div className="kiss-buttons">
            <div className="kiss-action-item">
              <button
                type="button"
                className="kiss-btn gold"
                title="Buy Pixel Coins"
                onClick={() => onOpenSheet({ kind: 'buy-pxc' })}
              >
                <ArrowDown size={19} strokeWidth={2.4} />
              </button>
              <span>Buy</span>
            </div>
            <div className="kiss-action-item">
              <button
                type="button"
                className="kiss-btn white"
                title="Transfer Funds"
                onClick={() => onOpenSheet({ kind: 'transfer' })}
              >
                <ArrowUp size={19} strokeWidth={2.4} />
              </button>
              <span>Transfer</span>
            </div>
            <div className="kiss-action-item">
              <button
                type="button"
                className="kiss-btn dark"
                title="Top Up Card"
                onClick={() => onOpenSheet({ kind: 'topup', cardId: activeCardDef.id })}
              >
                <Plus size={19} strokeWidth={2.4} />
              </button>
              <span>Top Up</span>
            </div>
          </div>
          <button type="button" className="pill-btn-dark" style={{ height: 34, padding: '0 12px', fontSize: 11.5 }} onClick={() => onNavigate('swap')}>
            Swap →
          </button>
        </div>
      </section>

      {/* Daily Login Reward banner (3 free matches only + streak) */}
      <section className={`daily-banner ${canClaimDaily ? '' : 'claimed'}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              background: canClaimDaily ? 'rgba(28,224,140,0.22)' : 'rgba(255,255,255,0.06)',
              display: 'grid',
              placeItems: 'center',
              color: canClaimDaily ? 'var(--jade)' : 'var(--text-dim)',
              flexShrink: 0,
            }}
          >
            {canClaimDaily ? <Sparkles size={16} /> : <Flame size={16} />}
          </div>
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>
              {canClaimDaily ? 'Daily Login Ready' : `Day ${state.streakDays} Streak Active`}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
              {canClaimDaily
                ? `${BASE_DAILY_FREE_MATCHES} free matches only${bonusDailyMatches > 0 ? ` (+${bonusDailyMatches} card perk)` : ''}`
                : `${state.freeMatchTickets} free match tickets queued`}
            </div>
          </div>
        </div>
        {canClaimDaily ? (
          <button
            type="button"
            className="daily-claim-btn"
            onClick={() => {
              const res = claimDailyLogin();
              onNotify(res.ok, res.message);
            }}
          >
            Claim +{BASE_DAILY_FREE_MATCHES + bonusDailyMatches}
          </button>
        ) : (
          <button type="button" className="section-link" onClick={() => onNavigate('matches')}>
            Play <ChevronRight size={14} />
          </button>
        )}
      </section>

      {/* Ref #13: Glowing card-sleeve dock with notched ^ pull-tab & Manage/Transfer pills */}
      <section className="sleeve-dock" style={sleeveStyle}>
        <div className="sleeve-peek-card">
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)', fontWeight: 600 }}>
              {activeCardDef.tierLabel}
            </div>
            <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2 }}>{activeCardDef.name}</div>
            <div style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', color: 'var(--text-dim)', marginTop: 6 }}>
              **** {activeCardDef.last4}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Card balance</div>
            <div style={{ fontSize: 17, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
              {formatPxc(activeCard.balancePxc, state.privacyMasked)}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
              {formatFiat(pxcToFiat(activeCard.balancePxc, region, state.pricingMode), region, state.privacyMasked)}
            </div>
          </div>
        </div>

        <div className="sleeve-pocket">
          <button
            type="button"
            className="sleeve-notch"
            title="Cycle next 3D card"
            onClick={cycleNextCard}
            aria-label="Switch active card"
          >
            <ChevronUp size={14} />
          </button>
          <div className="sleeve-meta">
            <span className="sleeve-wallet-pill">
              {activeCardDef.serverTier} · {activeCardDef.rights.length}/{ALL_PURCHASE_RIGHTS.length}
            </span>
            <button
              type="button"
              style={{ fontSize: 11.5, fontWeight: 700, color: '#fff', opacity: 0.92 }}
              onClick={cycleNextCard}
            >
              Switch card ›
            </button>
          </div>
          <div className="sleeve-btn-row">
            <button type="button" className="pill-btn-dark" onClick={() => onNavigate('cards')}>
              Manage Card
            </button>
            <button
              type="button"
              className="pill-btn-white"
              onClick={() => onOpenSheet({ kind: 'transfer', from: activeCardDef.id })}
            >
              Transfer
            </button>
          </div>
        </div>
      </section>

      {/* Ref #2: Revenue flow twin hatched dark rounded cards */}
      <div className="section-head">
        <span className="section-title">Revenue flow</span>
        <button type="button" className="section-link" onClick={onOpenActivity}>
          Ledger <ChevronRight size={14} />
        </button>
      </div>
      <div className="flow-grid">
        <button type="button" className="flow-card outcome" onClick={onOpenActivity}>
          <div className="flow-hatch-halo" />
          <div className="flow-arrow">
            <ArrowUpRight size={16} />
          </div>
          <div>
            <div className="flow-label">Outcome</div>
            <div className="flow-value">
              {formatFiat(pxcToFiat(outcomePxc, region, state.pricingMode), region, state.privacyMasked)}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
              {formatPxc(outcomePxc, state.privacyMasked)}
            </div>
          </div>
        </button>

        <button type="button" className="flow-card income" onClick={onOpenActivity}>
          <div className="flow-hatch-halo" />
          <div className="flow-arrow">
            <ArrowDownLeft size={16} />
          </div>
          <div>
            <div className="flow-label">Income</div>
            <div className="flow-value">
              {formatFiat(pxcToFiat(incomePxc, region, state.pricingMode), region, state.privacyMasked)}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
              {formatPxc(incomePxc, state.privacyMasked)}
            </div>
          </div>
        </button>
      </div>

      {/* Quick Vault snapshot */}
      <div className="section-head">
        <span className="section-title">3D Vault snapshot</span>
        <button type="button" className="section-link" onClick={() => onNavigate('vault')}>
          Open Vault <ChevronRight size={14} />
        </button>
      </div>
      <div className="row-list">
        {topHoldings.map((c) => {
          const qty = state.balances[c.id];
          const bd = breakdownVaultHolding(c.id, qty);
          return (
            <button
              key={c.id}
              type="button"
              className="asset-row"
              onClick={() => onInspectCurrency(c.id)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                <CurrencyIcon id={c.id} size={36} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{c.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{bd.summary}</div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                  {state.privacyMasked ? '•••' : formatQty(qty)} {c.id}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                  {formatFiat(pxcToFiat(qty * c.pxcRate, region, state.pricingMode), region, state.privacyMasked)}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Compact recent ledger */}
      <div className="section-head">
        <span className="section-title">Recent activity</span>
        <button type="button" className="section-link" onClick={onOpenActivity}>
          All <ChevronRight size={14} />
        </button>
      </div>
      <div className="row-list">
        {state.activity.slice(0, 3).map((a) => (
          <div key={a.id} className="asset-row" style={{ cursor: 'default' }}>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{a.title}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{a.subtitle}</div>
            </div>
            <div
              style={{
                fontSize: 12.5,
                fontWeight: 700,
                fontFamily: 'var(--font-mono)',
                color: a.pxcDelta > 0 ? 'var(--jade)' : a.pxcDelta < 0 ? '#f8fafc' : 'var(--text-dim)',
              }}
            >
              {a.pxcDelta > 0 ? '+' : ''}
              {a.pxcDelta === 0 ? a.badge : formatPxc(a.pxcDelta, state.privacyMasked)}
            </div>
          </div>
        ))}
      </div>
    </>
  );
};

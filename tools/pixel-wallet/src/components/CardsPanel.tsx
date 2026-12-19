import React from 'react';
import {
  ArrowLeftRight,
  Check,
  Crown,
  Eye,
  EyeOff,
  Gift,
  Lock,
  Plus,
  RotateCcw,
  Server,
  ShieldAlert,
  Snowflake,
  Sparkles,
} from 'lucide-react';
import {
  ALL_PURCHASE_RIGHTS,
  CARDS,
  PURCHASE_RIGHT_LABELS,
} from '../data/cards';
import { formatFiat, formatPxc, formatQty, pxcToFiat } from '../data/regions';
import { formatRecipe, useWallet } from '../state/walletStore';
import type { SheetRequest } from './SplitPaySheet';

interface CardsPanelProps {
  cardFlipped: boolean;
  onToggleFlip: () => void;
  onOpenSheet: (req: SheetRequest) => void;
  onNotify: (ok: boolean, msg: string) => void;
}

const ALL_RIGHTS = ALL_PURCHASE_RIGHTS;

export const CardsPanel: React.FC<CardsPanelProps> = ({
  cardFlipped,
  onToggleFlip,
  onOpenSheet,
  onNotify,
}) => {
  const {
    state,
    region,
    activeCard,
    activeCardDef,
    setActiveCard,
    setCardFinish,
    toggleCardFreeze,
    toggleCardReveal,
    setCardDailyLimit,
    cancelSubscription,
    claimMonthlyStipend,
    getAuroraActivity,
  } = useWallet();

  const canClaimStipend =
    activeCard.subscribed &&
    activeCardDef.monthlyPxc > 0 &&
    activeCard.monthlyClaimedMonth < state.simMonth;

  const auroraPct = Math.round(getAuroraActivity() * 100);

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' }}>3D Cards &amp; Tiers</h2>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 2 }}>
            Drag 3D deck · Click a card to focus · Double-click to flip
          </div>
        </div>
        <button
          type="button"
          className="pill-btn-dark"
          style={{ height: 34, padding: '0 12px', fontSize: 11.5 }}
          onClick={onToggleFlip}
        >
          <RotateCcw size={13} /> {cardFlipped ? 'Front' : 'Flip'}
        </button>
      </div>

      {/* Horizontal selector strip of all 6 cards */}
      <div className="card-strip">
        {CARDS.map((c) => {
          const rt = state.cards[c.id];
          const isAct = c.id === activeCardDef.id;
          const sw = c.finishes.find((f) => f.id === rt.finish)?.swatch || c.finishes[0].swatch;
          return (
            <button
              key={c.id}
              type="button"
              className={`card-mini-pill ${isAct ? 'is-active' : ''}`}
              onClick={() => setActiveCard(c.id)}
            >
              <span className="card-mini-swatch" style={{ background: sw }} />
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4 }}>
                  {c.name}
                  {!rt.subscribed && <Lock size={10} color="#9ca3af" />}
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-dim)' }}>
                  {rt.subscribed
                    ? `${formatQty(rt.balancePxc)} PXC`
                    : `${c.monthlyPxc} PXC/mo`}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active card header & finish switcher */}
      <div className="panel-card">
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span className={`tag ${activeCardDef.monthlyPxc > 0 ? 'gold' : ''}`}>
                {activeCardDef.monthlyPxc > 0 && <Crown size={10} />}
                {activeCardDef.tierLabel}
              </span>
              {activeCard.frozen && <span className="tag bad">FROZEN</span>}
              {!activeCard.subscribed && <span className="tag warn">PREVIEW · LOCKED</span>}
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, marginTop: 6 }}>{activeCardDef.name}</div>
            <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>{activeCardDef.subtitle}</div>
          </div>

          <div style={{ textAlign: 'right' }}>
            {activeCard.subscribed ? (
              <>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Loaded</div>
                <div style={{ fontSize: 18, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                  {formatPxc(activeCard.balancePxc, state.privacyMasked)}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                  {formatFiat(pxcToFiat(activeCard.balancePxc, region, state.pricingMode), region, state.privacyMasked)}
                </div>
              </>
            ) : (
              <>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Monthly</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--gold)' }}>
                  {activeCardDef.monthlyPxc} PXC
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                  {formatFiat(pxcToFiat(activeCardDef.monthlyPxc, region, state.pricingMode), region)}/mo
                </div>
              </>
            )}
          </div>
        </div>

        {/* Finish swatches for multi-finish cards (Radial Metal 3 finishes / Aurum Vertical 2 finishes) */}
        {activeCardDef.finishes.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>
              Finish:{' '}
              <strong style={{ color: '#fff' }}>
                {activeCardDef.finishes.find((f) => f.id === activeCard.finish)?.label}
              </strong>
            </span>
            <div className="finish-swatches">
              {activeCardDef.finishes.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  title={f.label}
                  className={`finish-dot ${activeCard.finish === f.id ? 'is-active' : ''}`}
                  style={{ background: f.swatch }}
                  onClick={() => setCardFinish(activeCardDef.id, f.id)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Membership Tier Progression: Servers, Match Quality, Escalating Match Price & Car Access */}
        <div className="tier-spec-grid">
          <div className="tier-spec-cell">
            <span className="tier-spec-lbl">
              <Server size={10} style={{ marginRight: 3, verticalAlign: -1 }} /> Server Tier
            </span>
            <span className={`tier-spec-val ${activeCardDef.dedicatedServers ? 'is-jade' : ''}`}>
              {activeCardDef.serverTier}
            </span>
          </div>
          <div className="tier-spec-cell">
            <span className="tier-spec-lbl">Match Quality</span>
            <span className="tier-spec-val">{activeCardDef.matchQualityLabel.split(' · ')[0]}</span>
          </div>
          <div className="tier-spec-cell">
            <span className="tier-spec-lbl">Price / Match</span>
            <span className="tier-spec-val is-gold">
              {activeCardDef.matchPriceMultiplier.toFixed(2).replace(/\.00$/, '.0')}×
              <small style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                {' '}({activeCardDef.matchRewardMultiplier.toFixed(2).replace(/\.00$/, '.0')}× prize)
              </small>
            </span>
          </div>
          <div className="tier-spec-cell">
            <span className="tier-spec-lbl">Cars Unlocked</span>
            <span className="tier-spec-val">{activeCardDef.carAccessLabel}</span>
          </div>
        </div>

        {/* Jade finish note / Reactive Aurora Glow Meter */}
        {activeCardDef.id === 'jade-premier' && activeCard.finish === 'jade-stone' && (
          <div className="jade-note-bar">
            <Sparkles size={12} color="#6ef5be" />
            <span>Translucent imperial jadeite slab · mottled veining &amp; subsurface edge glow</span>
          </div>
        )}
        {activeCardDef.id === 'jade-premier' && activeCard.finish === 'jade-aurora' && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 14,
              background: 'rgba(16, 232, 138, 0.08)',
              border: '1px solid rgba(16, 232, 138, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
              <span style={{ color: '#6ef5be', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Sparkles size={12} /> Dynamic Aurora Glow
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{auroraPct}%</span>
            </div>
            <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${auroraPct}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #0ea5a4, #10e88a)',
                }}
              />
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-dim)' }}>
              Brightens &amp; shifts hue as you spend and play matches ({formatQty(activeCard.totalSpentPxc)} PXC lifetime).
            </div>
          </div>
        )}

        {/* Primary card action buttons */}
        {activeCard.subscribed ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                className="pill-btn-white"
                onClick={() => onOpenSheet({ kind: 'topup', cardId: activeCardDef.id })}
              >
                <Plus size={15} /> Top Up
              </button>
              <button
                type="button"
                className="pill-btn-dark"
                onClick={() => onOpenSheet({ kind: 'transfer', from: activeCardDef.id })}
              >
                <ArrowLeftRight size={14} /> Transfer
              </button>
            </div>

            {canClaimStipend && (
              <button
                type="button"
                className="daily-claim-btn"
                style={{ width: '100%', height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                onClick={() => {
                  const res = claimMonthlyStipend(activeCardDef.id);
                  onNotify(res.ok, res.message);
                }}
              >
                <Gift size={15} /> Claim Month {state.simMonth} Drop: {formatRecipe(activeCardDef.monthlyStipend)}
              </button>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                className="pill-btn-dark"
                style={{ height: 34, fontSize: 11.5 }}
                onClick={() => toggleCardReveal(activeCardDef.id)}
              >
                {activeCard.revealed ? <EyeOff size={13} /> : <Eye size={13} />}
                {activeCard.revealed ? 'Hide digits' : 'Reveal digits'}
              </button>
              <button
                type="button"
                className="pill-btn-dark"
                style={{
                  height: 34,
                  fontSize: 11.5,
                  color: activeCard.frozen ? '#7dd3fc' : undefined,
                  borderColor: activeCard.frozen ? 'rgba(125,211,252,0.4)' : undefined,
                }}
                onClick={() => {
                  toggleCardFreeze(activeCardDef.id);
                  onNotify(true, activeCard.frozen ? `Unfroze ${activeCardDef.name}.` : `Froze ${activeCardDef.name}.`);
                }}
              >
                <Snowflake size={13} /> {activeCard.frozen ? 'Unfreeze' : 'Freeze card'}
              </button>
            </div>

            {/* Daily spending cap slider */}
            {activeCardDef.defaultDailyLimitPxc !== null && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                  <span style={{ color: 'var(--text-dim)' }}>Daily spend cap</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                    {formatQty(activeCard.spentTodayPxc)} / {activeCard.dailyLimitPxc} PXC
                  </span>
                </div>
                <input
                  type="range"
                  className="clean-range"
                  min={20}
                  max={activeCardDef.maxDailyLimitPxc}
                  step={10}
                  value={activeCard.dailyLimitPxc ?? activeCardDef.defaultDailyLimitPxc}
                  onChange={(e) => setCardDailyLimit(activeCardDef.id, Number(e.target.value))}
                />
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            className="cta-pay-white"
            style={{ height: 46, fontSize: 14 }}
            onClick={() => onOpenSheet({ kind: 'subscribe', cardId: activeCardDef.id })}
          >
            Subscribe · {activeCardDef.monthlyPxc} PXC/mo ({formatFiat(pxcToFiat(activeCardDef.monthlyPxc, region, state.pricingMode), region)})
          </button>
        )}
      </div>

      {/* Purchasing Rights Matrix (explicitly highlighting limited cards!) */}
      <div className="panel-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldAlert size={14} color={activeCardDef.rights.length === ALL_RIGHTS.length ? '#22d38a' : '#fb923c'} />
            Purchasing Rights
          </span>
          <span className="tag">{activeCardDef.rights.length} / {ALL_RIGHTS.length}</span>
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.45 }}>
          {activeCardDef.restrictionNote}
        </div>
        <div className="rights-grid">
          {ALL_RIGHTS.map((r) => {
            const ok = activeCardDef.rights.includes(r);
            return (
              <span key={r} className={`tag ${ok ? 'ok' : ''}`} style={{ opacity: ok ? 1 : 0.42 }}>
                {ok ? <Check size={10} /> : <Lock size={10} />}
                {PURCHASE_RIGHT_LABELS[r]}
              </span>
            );
          })}
        </div>
      </div>

      {/* Monthly perks & stats */}
      <div className="panel-card">
        <span className="section-title">Included Perks</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          <div className="stat-box">
            <div className="stat-box-val" style={{ fontSize: 14 }}>{activeCardDef.swapFeePct * 100}%</div>
            <div className="stat-box-lbl">Swap fee</div>
          </div>
          <div className="stat-box">
            <div className="stat-box-val" style={{ fontSize: 14, color: 'var(--jade)' }}>+{activeCardDef.bonusDailyMatches}</div>
            <div className="stat-box-lbl">Bonus free/day</div>
          </div>
          <div className="stat-box">
            <div className="stat-box-val" style={{ fontSize: 14, color: 'var(--gold)' }}>{activeCardDef.cashbackPct * 100}%</div>
            <div className="stat-box-lbl">Cashback</div>
          </div>
        </div>
        <ul style={{ margin: 0, paddingLeft: 17, fontSize: 12, color: 'var(--text-dim)', display: 'flex', flexDirection: 'column', gap: 5 }}>
          {activeCardDef.perks.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        {activeCard.subscribed && activeCardDef.monthlyPxc > 0 && (
          <button
            type="button"
            style={{ fontSize: 11.5, color: '#fda4af', alignSelf: 'flex-start', paddingTop: 4 }}
            onClick={() => {
              const res = cancelSubscription(activeCardDef.id);
              onNotify(res.ok, res.message);
            }}
          >
            Cancel subscription (returns loaded PXC to Vault)
          </button>
        )}
      </div>
    </>
  );
};

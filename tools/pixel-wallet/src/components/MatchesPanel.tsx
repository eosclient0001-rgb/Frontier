import React, { useEffect, useState } from 'react';
import { Check, Flame, Lock, Play, Server, Sparkles, Ticket, Trophy } from 'lucide-react';
import { CARDS, firstCardWithTier, type CardId } from '../data/cards';
import {
  BASE_DAILY_FREE_MATCHES,
  DAILY_STREAK_LABELS,
  MATCH_MODES,
  computeTieredMatchTerms,
} from '../data/catalog';
import { formatFiat, pxcToFiat } from '../data/regions';
import { formatRecipe, recipeToPxc, useWallet } from '../state/walletStore';

interface MatchesPanelProps {
  onNotify: (ok: boolean, msg: string) => void;
  onOpenCards?: () => void;
}

export const MatchesPanel: React.FC<MatchesPanelProps> = ({ onNotify, onOpenCards }) => {
  const {
    state,
    region,
    canClaimDaily,
    bonusDailyMatches,
    claimDailyLogin,
    playMatch,
    clearMatchOutcome,
    setActiveCard,
  } = useWallet();

  const [payCardId, setPayCardId] = useState<CardId>(
    state.cards[state.activeCardId]?.subscribed ? state.activeCardId : 'stealth-core'
  );
  const [preferFree, setPreferFree] = useState(false);

  // Sync card picker when user switches active card to another subscribed card
  useEffect(() => {
    if (state.cards[state.activeCardId]?.subscribed) {
      setPayCardId(state.activeCardId);
    }
  }, [state.activeCardId, state.cards]);

  const subscribedCards = CARDS.filter((c) => state.cards[c.id].subscribed);
  const selectedDef = CARDS.find((c) => c.id === payCardId) || CARDS[0];
  const winRate = state.matchesPlayed > 0 ? Math.round((state.matchesWon / state.matchesPlayed) * 100) : 0;

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <h2 className="panel-heading">Matches &amp; Servers</h2>
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 1 }}>
            {state.matchesWon}W – {state.matchesPlayed - state.matchesWon}L ({winRate}%) · Day {state.simDay}
          </div>
        </div>
        <span className="tag ok" style={{ fontSize: 11.5, padding: '5px 10px' }}>
          <Ticket size={12} /> {state.freeMatchTickets} Free
        </span>
      </div>

      {/* Active card server & tiered match-pricing card */}
      <div className="panel-card" style={{ padding: 12, gap: 9 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <select
            className="swap-select"
            value={payCardId}
            onChange={(e) => {
              const cid = e.target.value as CardId;
              setPayCardId(cid);
              setActiveCard(cid);
            }}
          >
            {subscribedCards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.serverTier} ({c.matchPriceMultiplier.toFixed(2).replace(/\.00$/, '.0')}×)
              </option>
            ))}
          </select>
          <span className={`tag ${selectedDef.dedicatedServers ? 'ok' : ''}`}>
            <Server size={10} /> {selectedDef.dedicatedServers ? 'DEDICATED' : 'P2P / RELAY'}
          </span>
        </div>

        <div className="tier-spec-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div className="tier-spec-cell">
            <span className="tier-spec-lbl">Queue Quality</span>
            <span className="tier-spec-val">{selectedDef.matchQualityLabel.split(' · ')[1]}</span>
          </div>
          <div className="tier-spec-cell">
            <span className="tier-spec-lbl">Price / Match</span>
            <span className="tier-spec-val is-gold">
              {selectedDef.matchPriceMultiplier.toFixed(2).replace(/\.00$/, '.0')}×
            </span>
          </div>
          <div className="tier-spec-cell">
            <span className="tier-spec-lbl">Win Payout</span>
            <span className="tier-spec-val is-jade">
              {selectedDef.matchRewardMultiplier.toFixed(2).replace(/\.00$/, '.0')}×
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: 11, color: 'var(--text-dim)' }}>
          <span>Higher card tiers unlock dedicated servers &amp; raise price per match for bigger stakes.</span>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-dim)', cursor: 'pointer' }}>
          <input type="checkbox" checked={preferFree} onChange={(e) => setPreferFree(e.target.checked)} />
          Use free tickets on basic queues (P2P Relay, 1.0× base payout)
        </label>
      </div>

      {/* Compact Daily Login 7-Day Streak */}
      <div className="panel-card" style={{ padding: 12, gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Flame size={14} color="#fb923c" /> Daily Login
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 1 }}>
              {BASE_DAILY_FREE_MATCHES} free matches/day{bonusDailyMatches > 0 ? ` (+${bonusDailyMatches} card perk)` : ''}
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
              <Sparkles size={11} style={{ marginRight: 4, verticalAlign: -1 }} />
              Claim +{BASE_DAILY_FREE_MATCHES + bonusDailyMatches}
            </button>
          ) : (
            <span className="tag ok"><Check size={10} /> Claimed</span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
          {DAILY_STREAK_LABELS.map((lbl, i) => {
            const dayNum = i + 1;
            const done = dayNum <= state.streakDays;
            const isNext = canClaimDaily && dayNum === (state.streakDays % 7) + 1;
            return (
              <div
                key={lbl}
                style={{
                  padding: '5px 2px',
                  borderRadius: 9,
                  textAlign: 'center',
                  background: done
                    ? 'rgba(28, 224, 140, 0.16)'
                    : isNext
                      ? 'rgba(249, 115, 22, 0.18)'
                      : 'rgba(255, 255, 255, 0.035)',
                  border: `1px solid ${
                    done ? 'rgba(28,224,140,0.4)' : isNext ? 'rgba(249,115,22,0.5)' : 'var(--border)'
                  }`,
                }}
              >
                <div style={{ fontSize: 8.5, color: 'var(--text-muted)' }}>D{dayNum}</div>
                <div style={{ fontSize: 11, fontWeight: 800, color: done ? 'var(--jade)' : '#fff', marginTop: 1 }}>
                  {done ? '✓' : `${BASE_DAILY_FREE_MATCHES}×`}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Latest match outcome banner */}
      {state.lastMatchOutcome && (
        <div
          className="panel-card"
          style={{
            background: state.lastMatchOutcome.won
              ? 'linear-gradient(135deg, rgba(28,224,140,0.16), rgba(16,20,24,0.92))'
              : 'linear-gradient(135deg, rgba(244,63,94,0.14), rgba(16,20,24,0.92))',
            borderColor: state.lastMatchOutcome.won ? 'rgba(28,224,140,0.45)' : 'rgba(244,63,94,0.4)',
            padding: 12,
            gap: 5,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 800, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 5 }}>
              <Trophy size={14} color={state.lastMatchOutcome.won ? '#22d38a' : '#fb923c'} />
              {state.lastMatchOutcome.modeName} — {state.lastMatchOutcome.won ? 'VICTORY' : 'FINISHED'}
            </span>
            <button type="button" className="section-link" onClick={clearMatchOutcome}>
              Dismiss
            </button>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>
            {state.lastMatchOutcome.serverTier} · Entry: {state.lastMatchOutcome.entryLabel} · Payout:{' '}
            <strong style={{ color: '#fff' }}>+{formatRecipe(state.lastMatchOutcome.reward)}</strong>
          </div>
        </div>
      )}

      {/* Tiered Match modes */}
      <div className="row-list" style={{ gap: 8 }}>
        {MATCH_MODES.map((m) => {
          const unlocked = selectedDef.tierRank >= m.minTierRank;
          const neededCard = firstCardWithTier(m.minTierRank);
          const canUseFree = m.freeTicketsCost !== null && state.freeMatchTickets >= m.freeTicketsCost;
          const willUseFree = unlocked && preferFree && canUseFree;
          const terms = computeTieredMatchTerms(m, selectedDef);
          const displayEntry = willUseFree ? null : unlocked ? terms.entryCost : computeTieredMatchTerms(m, neededCard).entryCost;
          const displayWin = willUseFree ? m.winReward : unlocked ? terms.winReward : computeTieredMatchTerms(m, neededCard).winReward;

          return (
            <div
              key={m.id}
              className="panel-card"
              style={{ padding: 12, gap: 8, opacity: unlocked ? 1 : 0.72 }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 13.5, fontWeight: 700 }}>{m.name}</span>
                    <span className="tag" style={{ color: m.accent, borderColor: `${m.accent}55` }}>{m.badge}</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>{m.subtitle}</div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Win prize</div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--jade)' }}>+{formatRecipe(displayWin)}</div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                  Entry:{' '}
                  <strong style={{ color: '#fff' }}>
                    {willUseFree
                      ? `${m.freeTicketsCost} Free Ticket${m.freeTicketsCost! > 1 ? 's' : ''}`
                      : formatRecipe(displayEntry!)}
                  </strong>
                  {!willUseFree && displayEntry && (
                    <span style={{ color: 'var(--text-muted)' }}>
                      {' '}({formatFiat(pxcToFiat(recipeToPxc(displayEntry), region, state.pricingMode), region)})
                    </span>
                  )}
                </div>

                {unlocked ? (
                  <button
                    type="button"
                    className="pill-btn-white"
                    style={{ height: 31, padding: '0 13px', fontSize: 11.5 }}
                    onClick={() => {
                      const res = playMatch({ modeId: m.id, cardId: payCardId, useFreeTickets: willUseFree });
                      onNotify(res.ok, res.message);
                    }}
                  >
                    <Play size={11} fill="#08080a" /> {willUseFree ? 'Enter Free' : 'Enter'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="pill-btn-dark"
                    style={{ height: 31, padding: '0 11px', fontSize: 11 }}
                    onClick={() => {
                      setActiveCard(neededCard.id);
                      if (onOpenCards) onOpenCards();
                      else onNotify(false, `Requires ${neededCard.name} (${neededCard.serverTier}).`);
                    }}
                  >
                    <Lock size={11} /> {neededCard.name}
                  </button>
                )}
              </div>
              {unlocked && !willUseFree && selectedDef.matchPriceMultiplier > 1 && (
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: -4 }}>
                  {selectedDef.serverTier} · {selectedDef.matchPriceMultiplier.toFixed(2).replace(/\.00$/, '.0')}× tier entry
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
};

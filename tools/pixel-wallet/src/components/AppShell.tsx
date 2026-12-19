import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bell,
  Box,
  Car,
  CreditCard,
  RotateCcw,
  Settings,
  Swords,
  Vault,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { getCardFinish } from '../data/cards';
import { GARAGE_CARS, GARAGE_SKINS } from '../data/catalog';
import { CURRENCIES, CURRENCY_MAP, breakdownVaultHolding, type CurrencyId } from '../data/currencies';
import { formatFiat, formatQty, getPxcUnitFiat } from '../data/regions';
import { useWallet, type AppTab } from '../state/walletStore';
import { WalletStage, type StageHoverInfo } from '../three/WalletStage';
import { CardsPanel } from './CardsPanel';
import { CurrencyIcon } from './CurrencyIcon';
import { GaragePanel } from './GaragePanel';
import { MatchesPanel } from './MatchesPanel';
import { ActivityModal, RegionModal, SettingsModal } from './Modals';
import { SplitPaySheet, type SheetRequest } from './SplitPaySheet';
import { SwapPanel } from './SwapPanel';
import { VaultPanel } from './VaultPanel';
import { WalletHomePanel } from './WalletHomePanel';

const NAV_ITEMS: { id: AppTab; label: string; icon: LucideIcon }[] = [
  { id: 'wallet', label: 'Wallet', icon: Wallet },
  { id: 'vault', label: 'Vault', icon: Vault },
  { id: 'cards', label: 'Cards', icon: CreditCard },
  { id: 'swap', label: 'Swap', icon: ArrowLeftRight },
  { id: 'garage', label: 'Garage', icon: Car },
  { id: 'matches', label: 'Play', icon: Swords },
];

export const AppShell: React.FC = () => {
  const { state, region, activeCard, activeCardDef, canClaimDaily, setActiveCard } = useWallet();

  const [tab, setTab] = useState<AppTab>('wallet');
  const [cardFlipped, setCardFlipped] = useState(false);
  const [inspectCurrency, setInspectCurrency] = useState<CurrencyId | null>(null);
  const [inspectAsBar, setInspectAsBar] = useState(false);
  const [focusVaultCurrency, setFocusVaultCurrency] = useState<CurrencyId | null>(null);
  const [swapFrom, setSwapFrom] = useState<CurrencyId>('PXC');
  const [swapTo, setSwapTo] = useState<CurrencyId>('JDX');
  const [stageHover, setStageHover] = useState<StageHoverInfo | null>(null);
  const [sheet, setSheet] = useState<SheetRequest>(null);
  const [regionOpen, setRegionOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; msg: string; id: number } | null>(null);

  const notify = useCallback((ok: boolean, msg: string) => {
    setToast({ ok, msg, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast((cur) => (cur?.id === toast.id ? null : cur)), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Reset card flip when changing active card
  useEffect(() => {
    setCardFlipped(false);
  }, [activeCardDef.id]);

  const handleNavigate = (next: AppTab) => {
    setInspectCurrency(null);
    setTab(next);
  };

  const handleInspect = (id: CurrencyId, asBar = false) => {
    setInspectCurrency(id);
    setInspectAsBar(asBar && Boolean(CURRENCY_MAP[id].barBundleSize));
  };

  const finishOpt = getCardFinish(activeCardDef, activeCard.finish);

  const inspectDef = inspectCurrency ? CURRENCY_MAP[inspectCurrency] : null;
  const previewCar = GARAGE_CARS.find((c) => c.id === state.previewCarId) || GARAGE_CARS[0];
  const previewSkin = state.previewSkinId
    ? GARAGE_SKINS.find((s) => s.id === state.previewSkinId) || null
    : null;

  const stageTitle = (() => {
    if (inspectDef) {
      return inspectAsBar && inspectDef.barLabel ? inspectDef.barLabel : inspectDef.name;
    }
    if (tab === 'vault') return `3D Vault · ${CURRENCIES.length} Reserves`;
    if (tab === 'cards') return `${activeCardDef.name} · ${finishOpt.label}`;
    if (tab === 'swap') return `Fixed Swap · ${swapFrom} → ${swapTo}`;
    if (tab === 'garage') return `${previewCar.name}${previewSkin ? ` · ${previewSkin.name}` : ''}`;
    if (tab === 'matches') return `${activeCardDef.name} · ${activeCardDef.serverTier}`;
    return `${activeCardDef.name} · ••${activeCardDef.last4}`;
  })();

  const stageDotColor = inspectDef
    ? inspectDef.color
    : tab === 'vault'
      ? '#e5b94c'
      : tab === 'garage'
        ? previewSkin?.accentColor || previewCar.accentColor
        : finishOpt.swatch;

  return (
    <div className="app-shell">
      {/* LEFT DEDICATED WALLET UI COLUMN (never overlaps 3D canvas) */}
      <aside className="wallet-column">
        <header className="top-header">
          <button
            type="button"
            className="brand-pill"
            onClick={() => handleNavigate('wallet')}
            title="AUREX Home"
          >
            <span className="brand-avatar-ring" aria-hidden="true">
              <span className="brand-avatar">A</span>
            </span>
            <span className="brand-text">
              <span className="brand-name aurex-wordmark">AUREX</span>
              <span className="brand-sub">1 PXC = {formatFiat(getPxcUnitFiat(region, state.pricingMode), region)}</span>
            </span>
          </button>

          <div className="header-actions">
            <button
              type="button"
              className="region-pill"
              onClick={() => setRegionOpen(true)}
              title="Change country & currency"
            >
              <span>{region.flag}</span>
              <span>{region.currency}</span>
            </button>
            <button
              type="button"
              className="icon-circle"
              onClick={() => setActivityOpen(true)}
              aria-label="Activity & notifications"
              title="Activity Ledger"
            >
              <Bell size={16} />
              {canClaimDaily && <span className="icon-dot" />}
            </button>
            <button
              type="button"
              className="icon-circle"
              onClick={() => setSettingsOpen(true)}
              aria-label="Wallet settings"
              title="Settings"
            >
              <Settings size={16} />
            </button>
          </div>
        </header>

        <main className="wallet-scroll">
          {tab === 'wallet' && (
            <WalletHomePanel
              onOpenSheet={setSheet}
              onNavigate={handleNavigate}
              onOpenActivity={() => setActivityOpen(true)}
              onInspectCurrency={(id) => handleInspect(id, id === 'GDM')}
              onNotify={notify}
            />
          )}
          {tab === 'vault' && (
            <VaultPanel
              focusCurrency={focusVaultCurrency}
              onFocusCurrency={(id) => {
                setInspectCurrency(null);
                setFocusVaultCurrency(id);
              }}
              onInspectCurrency={handleInspect}
              onOpenSwapWith={(from) => {
                setSwapFrom(from);
                setSwapTo(from === 'PXC' ? 'GDM' : 'PXC');
                handleNavigate('swap');
              }}
              onOpenSheet={setSheet}
            />
          )}
          {tab === 'cards' && (
            <CardsPanel
              cardFlipped={cardFlipped}
              onToggleFlip={() => setCardFlipped((f) => !f)}
              onOpenSheet={setSheet}
              onNotify={notify}
            />
          )}
          {tab === 'swap' && (
            <SwapPanel
              from={swapFrom}
              to={swapTo}
              onChangeFrom={setSwapFrom}
              onChangeTo={setSwapTo}
              onOpenRegions={() => setRegionOpen(true)}
              onInspectCurrency={(id) => handleInspect(id, false)}
              onNotify={notify}
            />
          )}
          {tab === 'garage' && <GaragePanel onOpenSheet={setSheet} />}
          {tab === 'matches' && <MatchesPanel onNotify={notify} onOpenCards={() => handleNavigate('cards')} />}
        </main>

        {toast && (
          <div className={`toast ${toast.ok ? 'ok' : 'err'}`} role="status">
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                flexShrink: 0,
                background: toast.ok ? 'var(--jade)' : 'var(--danger)',
              }}
            />
            <span>{toast.msg}</span>
          </div>
        )}

        {/* Permanently visible 6-tab bottom navigation footer */}
        <nav className="bottom-nav-wrap" aria-label="Primary navigation">
          <div className="bottom-nav">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`nav-item ${active ? 'is-active' : ''}`}
                  onClick={() => handleNavigate(id)}
                >
                  <Icon size={17} strokeWidth={active ? 2.4 : 1.9} />
                  <span>{label}</span>
                  {id === 'matches' && canClaimDaily && !active && <span className="nav-badge" />}
                </button>
              );
            })}
          </div>
        </nav>
      </aside>

      {/* RIGHT FULL-BLEED INTERACTIVE 3D STUDIO STAGE */}
      <section className="stage-column" aria-label="Interactive 3D showcase">
        <div className="stage-top-bar">
          <div className="stage-pill-label">
            <span className="stage-pill-dot" style={{ background: stageDotColor, boxShadow: `0 0 10px ${stageDotColor}` }} />
            <span style={{ color: '#f5f6f8' }}>{stageTitle}</span>
          </div>

          <div className="stage-controls">
            {inspectDef ? (
              <>
                {inspectDef.barBundleSize && (
                  <>
                    <button
                      type="button"
                      className={`stage-btn ${!inspectAsBar ? 'is-active' : ''}`}
                      onClick={() => setInspectAsBar(false)}
                    >
                      {inspectDef.unitForm === 'token' ? 'Hex Token' : 'Proof Coin'}
                    </button>
                    <button
                      type="button"
                      className={`stage-btn ${inspectAsBar ? 'is-active' : ''}`}
                      onClick={() => setInspectAsBar(true)}
                    >
                      <Box size={13} /> Foil Bar
                    </button>
                  </>
                )}
                <button type="button" className="stage-btn" onClick={() => setInspectCurrency(null)}>
                  <ArrowLeft size={13} /> Back
                </button>
              </>
            ) : tab === 'wallet' || tab === 'cards' || tab === 'matches' ? (
              <>
                <button
                  type="button"
                  className={`stage-btn ${cardFlipped ? 'is-active' : ''}`}
                  onClick={() => setCardFlipped((f) => !f)}
                >
                  <RotateCcw size={13} /> {cardFlipped ? 'Front' : 'Flip 3D'}
                </button>
                <button
                  type="button"
                  className="stage-btn"
                  onClick={() => handleNavigate('vault')}
                >
                  <Vault size={13} /> 3D Vault
                </button>
              </>
            ) : tab === 'vault' && focusVaultCurrency ? (
              <>
                <button
                  type="button"
                  className="stage-btn is-active"
                  onClick={() => handleInspect(focusVaultCurrency, focusVaultCurrency === 'GDM')}
                >
                  Macro Inspect
                </button>
                <button type="button" className="stage-btn" onClick={() => setFocusVaultCurrency(null)}>
                  Reset View
                </button>
              </>
            ) : null}
          </div>
        </div>

        <div className="stage-canvas-frame">
          <WalletStage
            tab={tab}
            cardFlipped={cardFlipped}
            onToggleCardFlip={() => setCardFlipped((f) => !f)}
            inspectCurrency={inspectCurrency}
            inspectAsBar={inspectAsBar}
            onSelectCurrencyFromVault={(id) => {
              setFocusVaultCurrency(id);
              handleInspect(id, false);
            }}
            onSelectCardFromDeck={(id) => setActiveCard(id)}
            onHoverInfo={setStageHover}
            swapFrom={swapFrom}
            swapTo={swapTo}
            focusVaultCurrency={focusVaultCurrency}
          />
        </div>

        <footer className="stage-bottom-bar">
          {inspectDef ? (
            <div className="stage-inspect-card">
              <CurrencyIcon id={inspectDef.id} size={38} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 13 }}>{inspectDef.name}</strong>
                  <span className="tag gold" style={{ fontFamily: 'var(--font-mono)' }}>
                    1 {inspectDef.id} = {inspectDef.pxcRate} PXC
                  </span>
                  <span className="tag">{inspectDef.grade}</span>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {inspectDef.tagline} · Hold <strong style={{ color: '#fff' }}>{formatQty(state.balances[inspectDef.id])} {inspectDef.id}</strong> (
                  {breakdownVaultHolding(inspectDef.id, state.balances[inspectDef.id]).summary})
                </div>
              </div>
            </div>
          ) : stageHover ? (
            <div className="stage-hover-readout">
              <strong style={{ fontSize: 12, color: '#f5f6f8' }}>{stageHover.label}</strong>
              <span style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>{stageHover.sub}</span>
            </div>
          ) : (
            <span className="stage-hint">
              {tab === 'vault'
                ? 'Drag to orbit · Scroll to zoom · Click any coin, bar, token or gem to inspect'
                : tab === 'cards'
                  ? 'Drag to tilt · Click side cards to switch · Double-click to flip'
                  : tab === 'garage'
                    ? 'Drag to inspect 3D vehicle · Orbiting pieces show required currencies'
                    : tab === 'swap'
                      ? 'Fixed locked ratio · Drag to inspect pair'
                      : 'Drag to tilt reflections · Double-click to flip · Open 3D Vault to inspect coins'}
            </span>
          )}
        </footer>
      </section>

      {/* MODALS & SHEETS */}
      <SplitPaySheet
        request={sheet}
        onClose={() => setSheet(null)}
        onNotify={notify}
        onOpenCards={() => handleNavigate('cards')}
      />
      <RegionModal open={regionOpen} onClose={() => setRegionOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} onNotify={notify} />
      <ActivityModal open={activityOpen} onClose={() => setActivityOpen(false)} />
    </div>
  );
};

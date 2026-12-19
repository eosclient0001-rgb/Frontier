import React, { useState } from 'react';
import { Car, Check, Lock, Palette, ShoppingBag } from 'lucide-react';
import { CARDS, cardHasRight, firstCardWithRight } from '../data/cards';
import { GARAGE_CARS, GARAGE_SKINS, type PriceRecipe } from '../data/catalog';
import type { CurrencyId } from '../data/currencies';
import { formatFiat, formatQty, pxcToFiat } from '../data/regions';
import { recipeToPxc, useWallet } from '../state/walletStore';
import type { SheetRequest } from './SplitPaySheet';

interface GaragePanelProps {
  onOpenSheet: (req: SheetRequest) => void;
}

export const GaragePanel: React.FC<GaragePanelProps> = ({ onOpenSheet }) => {
  const {
    state,
    region,
    setPreviewCar,
    setPreviewSkin,
    equipCar,
    equipSkin,
  } = useWallet();
  const [subTab, setSubTab] = useState<'cars' | 'skins'>('cars');
  const highestCard = CARDS.reduce(
    (best, c) => (state.cards[c.id].subscribed && c.tierRank > best.tierRank ? c : best),
    CARDS[0]
  );

  const renderRecipePills = (price: PriceRecipe) => {
    const entries = Object.entries(price).filter(([, v]) => (v ?? 0) > 0) as [CurrencyId, number][];
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {entries.map(([cid, qty]) => {
          const have =
            cid === 'PXC'
              ? state.balances.PXC + state.cards[state.activeCardId].balancePxc
              : state.balances[cid];
          const ok = have + 1e-6 >= qty;
          return (
            <span key={cid} className={`tag ${ok ? 'ok' : 'warn'}`} style={{ fontFamily: 'var(--font-mono)' }}>
              {formatQty(qty)} {cid}
            </span>
          );
        })}
      </div>
    );
  };

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <h2 className="panel-heading">Garage &amp; Store</h2>
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 1 }}>
            Tier: <strong style={{ color: '#f5f6f8' }}>{highestCard.name}</strong> · {highestCard.carAccessLabel}
          </div>
        </div>
        <div className="segmented">
          <button type="button" className={subTab === 'cars' ? 'is-active' : ''} onClick={() => setSubTab('cars')}>
            <Car size={12} style={{ marginRight: 4, verticalAlign: -1 }} /> Cars
          </button>
          <button type="button" className={subTab === 'skins' ? 'is-active' : ''} onClick={() => setSubTab('skins')}>
            <Palette size={12} style={{ marginRight: 4, verticalAlign: -1 }} /> Skins
          </button>
        </div>
      </div>

      {subTab === 'cars' ? (
        <div className="row-list" style={{ gap: 10 }}>
          {GARAGE_CARS.map((car) => {
            const owned = state.ownedCars.includes(car.id);
            const equipped = state.equippedCarId === car.id;
            const previewing = state.previewCarId === car.id;
            const totalPxc = recipeToPxc(car.price);
            const activeCanBuy =
              state.cards[state.activeCardId].subscribed && cardHasRight(state.activeCardId, car.requiredRight);
            const anySubCanBuy = CARDS.some(
              (c) => state.cards[c.id].subscribed && c.rights.includes(car.requiredRight)
            );
            const minCard = firstCardWithRight(car.requiredRight);

            return (
              <div
                key={car.id}
                className="panel-card"
                style={{
                  padding: 13,
                  gap: 10,
                  cursor: 'pointer',
                  borderColor: previewing ? 'rgba(255,255,255,0.34)' : undefined,
                  background: previewing ? 'var(--surface-2)' : undefined,
                }}
                onClick={() => setPreviewCar(car.id)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          background: car.accentColor,
                          boxShadow: `0 0 8px ${car.accentColor}`,
                        }}
                      />
                      <span style={{ fontSize: 14.5, fontWeight: 800 }}>{car.name}</span>
                      <span className="tag">{car.classLabel}</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginTop: 3 }}>
                      {car.description}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--gold)' }}>{totalPxc} PXC eq.</div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {formatFiat(pxcToFiat(totalPxc, region, state.pricingMode), region)}
                    </div>
                  </div>
                </div>

                {/* Compact performance bars */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: 10.5, color: 'var(--text-dim)' }}>
                  {(['speed', 'handling', 'boost'] as const).map((k) => (
                    <div key={k}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                        <span style={{ textTransform: 'capitalize' }}>{k}</span>
                        <span style={{ color: '#fff', fontWeight: 700 }}>{car.stats[k]}</span>
                      </div>
                      <div style={{ height: 4, borderRadius: 999, background: 'rgba(255,255,255,0.08)' }}>
                        <div style={{ width: `${car.stats[k]}%`, height: '100%', borderRadius: 999, background: car.accentColor }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  {owned ? <span className="tag ok"><Check size={11} /> Owned</span> : renderRecipePills(car.price)}
                  <div onClick={(e) => e.stopPropagation()} style={{ marginLeft: 'auto' }}>
                    {owned ? (
                      <button
                        type="button"
                        className={equipped ? 'pill-btn-dark' : 'pill-btn-white'}
                        style={{ height: 32, padding: '0 14px', fontSize: 11.5 }}
                        onClick={() => equipCar(car.id)}
                      >
                        {equipped ? 'Equipped' : 'Equip'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={activeCanBuy || anySubCanBuy ? 'pill-btn-white' : 'pill-btn-dark'}
                        style={{ height: 32, padding: '0 14px', fontSize: 11.5 }}
                        onClick={() => {
                          setPreviewCar(car.id);
                          onOpenSheet({ kind: 'catalog-buy', itemKind: 'car', itemId: car.id });
                        }}
                      >
                        {!activeCanBuy && !anySubCanBuy ? (
                          <>
                            <Lock size={12} /> {minCard.name}
                          </>
                        ) : (
                          <>
                            <ShoppingBag size={12} /> Buy
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="row-list" style={{ gap: 8 }}>
          {GARAGE_SKINS.map((skin) => {
            const owned = state.ownedSkins.includes(skin.id);
            const equipped = state.equippedSkinId === skin.id;
            const previewing = state.previewSkinId === skin.id;
            const totalPxc = recipeToPxc(skin.price);
            const anyCanBuy = CARDS.some(
              (c) => state.cards[c.id].subscribed && c.rights.includes(skin.requiredRight)
            );
            const minCard = firstCardWithRight(skin.requiredRight);

            return (
              <div
                key={skin.id}
                className="panel-card"
                style={{
                  padding: 12,
                  gap: 8,
                  cursor: 'pointer',
                  borderColor: previewing ? 'rgba(255,255,255,0.34)' : undefined,
                  background: previewing ? 'var(--surface-2)' : undefined,
                }}
                onClick={() => setPreviewSkin(skin.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        background:
                          skin.finish === 'prism'
                            ? 'conic-gradient(#67e8f9, #a78bfa, #f472b6, #fde68a, #34d399, #67e8f9)'
                            : `linear-gradient(135deg, ${skin.primaryColor}, ${skin.secondaryColor})`,
                        border: `1.5px solid ${skin.accentColor}`,
                        flexShrink: 0,
                      }}
                    />
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 700 }}>{skin.name}</span>
                        <span className={`tag ${skin.rarity === 'Legendary' ? 'gold' : skin.rarity === 'Epic' ? 'warn' : ''}`}>
                          {skin.rarity}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{skin.description}</div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0, fontSize: 11.5, color: 'var(--text-dim)' }}>
                    {totalPxc} PXC
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  {owned ? <span className="tag ok"><Check size={10} /> Owned</span> : renderRecipePills(skin.price)}
                  <div onClick={(e) => e.stopPropagation()} style={{ marginLeft: 'auto' }}>
                    {owned ? (
                      <button
                        type="button"
                        className={equipped ? 'pill-btn-dark' : 'pill-btn-white'}
                        style={{ height: 30, padding: '0 12px', fontSize: 11 }}
                        onClick={() => equipSkin(equipped ? null : skin.id)}
                      >
                        {equipped ? 'Equipped' : 'Apply'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={anyCanBuy ? 'pill-btn-white' : 'pill-btn-dark'}
                        style={{ height: 30, padding: '0 12px', fontSize: 11 }}
                        onClick={() => {
                          setPreviewSkin(skin.id);
                          onOpenSheet({ kind: 'catalog-buy', itemKind: 'skin', itemId: skin.id });
                        }}
                      >
                        {anyCanBuy ? 'Buy' : `🔒 ${minCard.name}`}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};

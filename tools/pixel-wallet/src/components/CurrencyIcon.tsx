import React from 'react';
import { CURRENCY_MAP, type CurrencyId } from '../data/currencies';

interface CurrencyIconProps {
  id: CurrencyId;
  size?: number;
}

/** Crisp tactile mini SVG silhouette echoing each currency's physical 3D form. */
export const CurrencyIcon: React.FC<CurrencyIconProps> = ({ id, size = 38 }) => {
  const def = CURRENCY_MAP[id];
  const isPrism = id === 'OPL';
  const bg = isPrism
    ? 'conic-gradient(from 40deg, #67e8f9, #a78bfa, #f472b6, #fde68a, #34d399, #67e8f9)'
    : `radial-gradient(circle at 30% 25%, ${def.glow}, ${def.color} 68%, #16171c 135%)`;

  return (
    <div
      className="currency-orb"
      style={{
        width: size,
        height: size,
        background: bg,
        color: '#0b0c0f',
      }}
      aria-hidden="true"
    >
      {id === 'PXC' ? (
        <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="9.5" stroke="#2c1e04" strokeWidth="2" />
          <rect x="8.3" y="8.3" width="7.4" height="7.4" fill="#12100b" stroke="#f7df94" strokeWidth="1.2" />
        </svg>
      ) : id === 'JDC' ? (
        <svg width={size * 0.58} height={size * 0.58} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="9.4" stroke="rgba(225,255,242,0.9)" strokeWidth="2" fill="rgba(4,48,30,0.38)" />
          <rect x="8.4" y="8.4" width="7.2" height="7.2" fill="#031a11" stroke="#b8fae0" strokeWidth="1.3" />
        </svg>
      ) : id === 'JDX' ? (
        <svg width={size * 0.58} height={size * 0.58} viewBox="0 0 24 24" fill="none">
          <polygon points="8,2.5 16.5,2.5 21,9 15.5,21.5 7,21.5 3,15" stroke="#d4ffec" strokeWidth="1.8" fill="rgba(4,54,34,0.46)" />
          <line x1="9" y1="17" x2="13.5" y2="6.5" stroke="#9cfad3" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="14.6" cy="14.6" r="2.2" stroke="#d4ffec" strokeWidth="1.4" />
        </svg>
      ) : def.unitForm === 'token' ? (
        <svg width={size * 0.58} height={size * 0.58} viewBox="0 0 24 24" fill="none">
          <polygon points="6.5,3 17.5,3 22,12 17.5,21 6.5,21 2,12" stroke="rgba(18,12,8,0.8)" strokeWidth="2" fill="rgba(255,255,255,0.18)" />
          <circle cx="12" cy="12" r="3.4" stroke="rgba(18,12,8,0.85)" strokeWidth="2" />
        </svg>
      ) : def.unitForm === 'gem' ? (
        <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none">
          <polygon points="12,2 20,9 16,21 8,21 4,9" fill="rgba(255,255,255,0.28)" stroke="rgba(255,255,255,0.88)" strokeWidth="1.8" />
          <polyline points="4,9 12,12 20,9" stroke="rgba(255,255,255,0.72)" strokeWidth="1.4" />
        </svg>
      ) : isPrism ? (
        <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none">
          <polygon points="12,3 20,12 12,21 4,12" fill="#0f172a" stroke="#fde68a" strokeWidth="2" />
          <circle cx="12" cy="12" r="2.2" fill="#34d399" />
        </svg>
      ) : (
        <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none">
          <polyline points="5,14 12,6 19,14" stroke="#1f1503" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <polyline points="8,18.5 12,13.5 16,18.5" stroke="#1f1503" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
};

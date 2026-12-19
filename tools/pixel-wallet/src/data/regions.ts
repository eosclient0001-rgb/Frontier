export type PricingMode = 'parity' | 'fx';

export interface RegionInfo {
  code: string;
  country: string;
  flag: string;
  currency: string;
  symbol: string;
  symbolAfter?: boolean;
  decimals: number;
  /** Fixed local-market parity price for 1 Pixel Coin (PXC), calibrated to Dec 2026 local retail benchmarks. */
  pxcLocalParity: number;
  /** Spot units of local currency per 1 USD (ECB / CBN reference, Dec 2026). */
  perUsdFx: number;
  /** Regional tier note shown in the global pricing table. */
  tier: 'Local Parity' | 'Baseline' | 'Premium Market' | 'Emerging Parity';
}

export const US_PXC_BASELINE_USD = 0.75;
export const FX_BENCHMARK_DATE = 'Dec 2026';

export const REGIONS: readonly RegionInfo[] = [
  { code: 'ZA', country: 'South Africa', flag: '🇿🇦', currency: 'ZAR', symbol: 'R', decimals: 2, pxcLocalParity: 9.50, perUsdFx: 17.57, tier: 'Local Parity' },
  { code: 'US', country: 'United States', flag: '🇺🇸', currency: 'USD', symbol: '$', decimals: 2, pxcLocalParity: 0.75, perUsdFx: 1.00, tier: 'Baseline' },
  { code: 'GB', country: 'United Kingdom', flag: '🇬🇧', currency: 'GBP', symbol: '£', decimals: 2, pxcLocalParity: 0.65, perUsdFx: 0.7768, tier: 'Local Parity' },
  { code: 'EU', country: 'Eurozone', flag: '🇪🇺', currency: 'EUR', symbol: '€', decimals: 2, pxcLocalParity: 0.75, perUsdFx: 0.9299, tier: 'Local Parity' },
  { code: 'CA', country: 'Canada', flag: '🇨🇦', currency: 'CAD', symbol: 'C$', decimals: 2, pxcLocalParity: 1.00, perUsdFx: 1.442, tier: 'Local Parity' },
  { code: 'AU', country: 'Australia', flag: '🇦🇺', currency: 'AUD', symbol: 'A$', decimals: 2, pxcLocalParity: 1.50, perUsdFx: 1.542, tier: 'Premium Market' },
  { code: 'NZ', country: 'New Zealand', flag: '🇳🇿', currency: 'NZD', symbol: 'NZ$', decimals: 2, pxcLocalParity: 1.60, perUsdFx: 1.864, tier: 'Premium Market' },
  { code: 'CH', country: 'Switzerland', flag: '🇨🇭', currency: 'CHF', symbol: 'CHF ', decimals: 2, pxcLocalParity: 1.00, perUsdFx: 0.865, tier: 'Premium Market' },
  { code: 'JP', country: 'Japan', flag: '🇯🇵', currency: 'JPY', symbol: '¥', decimals: 0, pxcLocalParity: 160, perUsdFx: 161.87, tier: 'Premium Market' },
  { code: 'KR', country: 'South Korea', flag: '🇰🇷', currency: 'KRW', symbol: '₩', decimals: 0, pxcLocalParity: 1200, perUsdFx: 1325.4, tier: 'Premium Market' },
  { code: 'SG', country: 'Singapore', flag: '🇸🇬', currency: 'SGD', symbol: 'S$', decimals: 2, pxcLocalParity: 1.20, perUsdFx: 1.299, tier: 'Premium Market' },
  { code: 'AE', country: 'United Arab Emirates', flag: '🇦🇪', currency: 'AED', symbol: 'AED ', decimals: 2, pxcLocalParity: 2.75, perUsdFx: 3.6725, tier: 'Local Parity' },
  { code: 'SE', country: 'Sweden', flag: '🇸🇪', currency: 'SEK', symbol: ' kr', symbolAfter: true, decimals: 2, pxcLocalParity: 8.50, perUsdFx: 10.50, tier: 'Local Parity' },
  { code: 'PL', country: 'Poland', flag: '🇵🇱', currency: 'PLN', symbol: ' zł', symbolAfter: true, decimals: 2, pxcLocalParity: 2.80, perUsdFx: 4.153, tier: 'Local Parity' },
  { code: 'CN', country: 'China', flag: '🇨🇳', currency: 'CNY', symbol: '¥', decimals: 2, pxcLocalParity: 3.50, perUsdFx: 6.692, tier: 'Emerging Parity' },
  { code: 'BR', country: 'Brazil', flag: '🇧🇷', currency: 'BRL', symbol: 'R$', decimals: 2, pxcLocalParity: 2.50, perUsdFx: 5.765, tier: 'Emerging Parity' },
  { code: 'MX', country: 'Mexico', flag: '🇲🇽', currency: 'MXN', symbol: 'MX$', decimals: 2, pxcLocalParity: 8.00, perUsdFx: 19.93, tier: 'Emerging Parity' },
  { code: 'IN', country: 'India', flag: '🇮🇳', currency: 'INR', symbol: '₹', decimals: 0, pxcLocalParity: 25, perUsdFx: 92.19, tier: 'Emerging Parity' },
  { code: 'NG', country: 'Nigeria', flag: '🇳🇬', currency: 'NGN', symbol: '₦', decimals: 0, pxcLocalParity: 400, perUsdFx: 1397.5, tier: 'Emerging Parity' },
  { code: 'KE', country: 'Kenya', flag: '🇰🇪', currency: 'KES', symbol: 'KSh ', decimals: 0, pxcLocalParity: 50, perUsdFx: 129.2, tier: 'Emerging Parity' },
  { code: 'PH', country: 'Philippines', flag: '🇵🇭', currency: 'PHP', symbol: '₱', decimals: 0, pxcLocalParity: 25, perUsdFx: 64.11, tier: 'Emerging Parity' },
  { code: 'TH', country: 'Thailand', flag: '🇹🇭', currency: 'THB', symbol: '฿', decimals: 0, pxcLocalParity: 18, perUsdFx: 34.06, tier: 'Emerging Parity' },
  { code: 'MY', country: 'Malaysia', flag: '🇲🇾', currency: 'MYR', symbol: 'RM', decimals: 2, pxcLocalParity: 2.20, perUsdFx: 4.174, tier: 'Emerging Parity' },
  { code: 'TR', country: 'Turkey', flag: '🇹🇷', currency: 'TRY', symbol: '₺', decimals: 0, pxcLocalParity: 22, perUsdFx: 51.23, tier: 'Emerging Parity' },
] as const;

export const REGION_MAP: Record<string, RegionInfo> = Object.fromEntries(
  REGIONS.map((r) => [r.code, r])
);

export function getPxcUnitFiat(region: RegionInfo, mode: PricingMode = 'parity'): number {
  if (mode === 'fx') {
    const raw = US_PXC_BASELINE_USD * region.perUsdFx;
    return region.decimals === 0 ? Math.round(raw) : Math.round(raw * 100) / 100;
  }
  return region.pxcLocalParity;
}

export function pxcToFiat(pxc: number, region: RegionInfo, mode: PricingMode = 'parity'): number {
  return pxc * getPxcUnitFiat(region, mode);
}

export function formatFiat(amount: number, region: RegionInfo, masked = false): string {
  if (masked) return region.symbolAfter ? `••••${region.symbol}` : `${region.symbol}••••`;
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: region.decimals,
    maximumFractionDigits: region.decimals,
  });
  const sign = amount < -1e-6 ? '-' : '';
  return region.symbolAfter ? `${sign}${formatted}${region.symbol}` : `${sign}${region.symbol}${formatted}`;
}

export function splitFiatParts(amount: number, region: RegionInfo, masked = false): {
  prefix: string;
  whole: string;
  frac: string;
  suffix: string;
} {
  if (masked) {
    return {
      prefix: region.symbolAfter ? '' : region.symbol,
      whole: '••••',
      frac: region.decimals > 0 ? '.••' : '',
      suffix: region.symbolAfter ? region.symbol : '',
    };
  }
  const abs = Math.abs(amount);
  const sign = amount < -1e-6 ? '-' : '';
  const fixed = abs.toLocaleString('en-US', {
    minimumFractionDigits: region.decimals,
    maximumFractionDigits: region.decimals,
  });
  const dot = fixed.indexOf('.');
  return {
    prefix: sign + (region.symbolAfter ? '' : region.symbol),
    whole: dot >= 0 ? fixed.slice(0, dot) : fixed,
    frac: dot >= 0 ? fixed.slice(dot) : '',
    suffix: region.symbolAfter ? region.symbol : '',
  };
}

export function formatPxc(amount: number, masked = false, maxDecimals = 2): string {
  if (masked) return '••• PXC';
  const rounded = Math.round(amount * 100) / 100;
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 1e-4;
  return `${rounded.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: isWhole ? 0 : maxDecimals,
  })} PXC`;
}

export function formatQty(amount: number, maxDecimals = 2): string {
  const rounded = Math.round(amount * 100) / 100;
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 1e-4;
  return rounded.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: isWhole ? 0 : maxDecimals,
  });
}

export function parityIndexVsUs(region: RegionInfo): number {
  const usdEq = region.pxcLocalParity / region.perUsdFx;
  return Math.round((usdEq / US_PXC_BASELINE_USD) * 100);
}

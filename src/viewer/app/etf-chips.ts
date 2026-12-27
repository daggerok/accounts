// The nine quick filters above Positions, in the order of the owner's brief (plan etf-strategy-enums section 6, P4), and
// the badges drawn in red. The only place outside tests where an id of the published lists is written
import type { FilterChip } from '../../shared/filter-chips';
import { t } from './i18n';

export interface EtfChip extends FilterChip {
  label: () => string;
  hint: () => string;
  /** what the chip reads: the badges of the hub, or its comparison with SPY and QQQ */
  needs?: 'profile' | 'versus';
  /** drawn switched off until a held fund has a checked badge of this id */
  needsVerified?: { field: 'role'; id: string; reason: () => string };
}

/** badges that warn: a fund that sends a Schedule K-1 */
export const ALERT_BADGES: readonly string[] = ['SCHEDULE_K1'];

const WHEEL = 'OPTIONS_WHEEL_READY';

export const ETF_CHIPS: readonly EtfChip[] = [
  { id: 'no-k1', filters: { 'etf:tax': 'NO_K1_VERIFIED' }, needs: 'profile', label: () => t('1099-Only (No K-1)'),
    hint: () => t('Funds checked to report on Form 1099, with no Schedule K-1. Example: SCHD. Press to keep only them, press again to take the filter off') },
  { id: 'beats-core', filters: { 'buy:eVsSpy': '>0', 'buy:eVsQqq': '>0' }, needs: 'versus', label: () => t('Beats SPYM & QQQM'),
    hint: () => t('More wins than losses over 1, 3 and 5 years against both SPY and QQQ, which SPYM and QQQM follow within 0.1 point a year. Example: 2 horizons won and 1 lost passes. Press to keep only such rows') },
  { id: 'drip-price', filters: { lastPrice: '<50' }, label: () => t('Price < $50 (DRIP)'),
    hint: () => t('Last price under $50, so a dividend buys a noticeable part of a share. Example: $10 at $25 buys 0.4 share. Press to keep only the cheaper rows') },
  { id: 'options-liquid', filters: { 'etf:role': WHEEL }, needs: 'profile', label: () => t('Options Liquid (Tight Spread)'),
    needsVerified: { field: 'role', id: WHEEL, reason: () => t('Switched off: option open interest and spreads are not measured yet, no source of option liquidity answers scripts') },
    hint: () => t('Funds with liquid options for covered calls and cash-secured puts. Example: a tight spread costs little to open and close. Press to keep only them') },
  { id: 'equal-weighted', filters: { 'etf:weighting': 'EQUAL_WEIGHTED' }, needs: 'profile', label: () => t('Equal-Weighted'),
    hint: () => t('Funds that give every holding the same weight. Example: 50 stocks at 2% each, so no giant dominates. Press to keep only them') },
  { id: 'currency-hedged', filters: { 'etf:strategy': 'CURRENCY_HEDGED' }, needs: 'profile', label: () => t('Currency-Hedged'),
    hint: () => t('Foreign stocks with the currency swing removed. Example: the euro falls, a hedged fund does not lose from it. Press to keep only them') },
  { id: 'international', filters: { 'etf:strategy': 'INTERNATIONAL_EQUITY' }, needs: 'profile', label: () => t('International'),
    hint: () => t('Funds of stocks outside the US. Example: add them to spread the risk of one country. Press to keep only them') },
  { id: 'metals-miners', filters: { 'etf:strategy': 'METALS_AND_MINERS' }, needs: 'profile', label: () => t('Metals/Miners'),
    hint: () => t('Metals and mining companies. Example: a gold miners fund often moves with the gold price. Press to keep only them') },
  { id: 'options-income', filters: { 'etf:strategy': 'OPTIONS_INCOME' }, needs: 'profile', label: () => t('Options Income'),
    hint: () => t('Funds that pay out income from selling options, such as covered calls. Example: a high payout, less of the rise kept. Press to keep only them') },
];

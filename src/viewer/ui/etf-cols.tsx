/// <reference lib="esnext" />
// The five ETF strategy columns of Positions (plan etf-strategy-enums section 6, P3): badges from the hub's file
// (shared/etf-profile.ts), each with a pick list of the file's own names. Hidden until turned on
import type { Locale } from '../../shared/criteria';
import { ETF_FIELDS, badgeName, badgeTip, choicesOf, etfKey, type EtfBadge, type EtfEnums, type EtfField } from '../../shared/etf-profile';
import type { CriteriaState } from '../app/criteria-feed';
import { ALERT_BADGES } from '../app/etf-chips';
import { t } from '../app/i18n';
import { DASH } from '../app/format';
import { CellChip, type CellTone } from './CellChip';
import { CellScroll } from './CellScroll';
import type { Col } from './position-cols';

export const ETF_GROUP = (): string => t('Our columns: ETF strategy');

const TEXTS: Record<EtfField, () => [label: string, hint: string]> = {
  strategy: () => [t('Strategy'), t("The fund's place in your ETF strategy: the main category first, then its other tags. These are your own labels. Example: Low volatility, then International. Pick from the list before the name to see such funds")],
  benchmark: () => [t('Benchmark'), t('The index the fund follows, or Active when it follows none. Example: S&P 500. Compare funds of one index by cost and yield. A ? with a dashed border means the label is not checked against the issuer yet')],
  weighting: () => [t('Weighting'), t('How the fund weighs its holdings. Example: Equal-weighted gives every company the same share. Pick from the list to compare one method. A ? with a dashed border means the label is not checked against the issuer yet')],
  tax: () => [t('Tax profile'), t('1099-Only: checked, no Schedule K-1. Then how the payouts are taxed: 1099 QDI (95% or more qualified, official figure), ROC + QDI, ordinary. Example: in a taxable account QDI is taxed lower than ordinary income. A ? means not checked yet')],
  role: () => [t('Role'), t('What the fund is for: Core (the others are compared with it), DRIP (buy and reinvest) or Options wheel. Example: a DRIP fund is left to compound. A ? means not checked yet, option liquidity is not measured')],
};
const NO_DATA = (): string => t('No badge data from the ETFs hub yet: the column stays empty and is read again later');

const toneOf = (field: EtfField, b: EtfBadge, i: number): CellTone => {
  if (ALERT_BADGES.indexOf(b.id) >= 0) return b.verified ? 'alert' : 'alertDraft';
  if (!b.verified) return 'draft';
  return field === 'strategy' && i === 0 ? 'brand' : 'plain';
};
const nameOf = (enums: EtfEnums, field: EtfField, b: EtfBadge, locale: Locale): string => `${badgeName(enums, field, b.id, locale)}${b.verified ? '' : ' ?'}`;

const NO_ENUMS: EtfEnums = { category: [], benchmark: [], weighting: [], tax: [], role: [] };

export function etfCols(state: CriteriaState | null, locale: Locale): Col[] {
  const enums = state?.profile?.enums ?? NO_ENUMS;
  return ETF_FIELDS.map((field): Col => {
    const [label, hint] = TEXTS[field]();
    return {
      key: etfKey(field), label, hint: state?.profile ? hint : `${hint}\n${NO_DATA()}`, merge: 'static', group: ETF_GROUP(), ours: true, text: true,
      match: 'contains', choices: choicesOf(enums, field),
      choiceName: (id) => badgeName(enums, field, id, locale), choiceHint: (id) => badgeTip(enums, field, id, locale) || undefined,
      // the chips are measured by their names, not by the ids a filter reads
      widthText: (p) => p.etf?.[field].map((b) => nameOf(enums, field, b, locale)).join('  ') ?? '',
      cell: (p) => {
        const list = p.etf?.[field];
        if (!list?.length) return DASH;
        return (
          <CellScroll>
            <span className="inline-flex items-center gap-1 align-middle" data-badges>
              {list.map((b, i) => (
                <CellChip key={b.id} tone={toneOf(field, b, i)} data-badge={b.id} data-draft={b.verified ? undefined : ''}
                  title={[badgeName(enums, field, b.id, locale), badgeTip(enums, field, b.id, locale), b.verified ? '' : t('Not checked against the issuer yet')].filter(Boolean).join('\n')}>
                  {nameOf(enums, field, b, locale)}
                </CellChip>
              ))}
            </span>
          </CellScroll>
        );
      },
    };
  });
}

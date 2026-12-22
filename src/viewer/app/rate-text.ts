/// <reference lib="esnext" />
// The XIRR and TWR of a Positions cell as a number and as the text the cell shows: one rule for the cell, its width, its
// order and its filter
import type { TrCellLike } from '../../shared/model';
import { DASH, signedPct } from './format';
import { t } from './i18n';
import type { Xirr } from './xirr';

export type RateKind = 'xirr' | 'twr';
type Rates = TrCellLike['rates'];

export const rateValue = (r: Rates, kind: RateKind): number | null => (kind === 'xirr' ? r?.xirr?.pct : r?.twr) ?? null;
/** an XIRR as shown: a yearly rate is the number alone, a span under a year names its days ("+4.10% / 120d") */
export const xirrText = (x: Xirr | null | undefined): string => (!x ? DASH : x.annual ? signedPct(x.pct) : `${signedPct(x.pct)} / ${t('{n}d', { n: x.days })}`);
export const rateText = (r: Rates, kind: RateKind): string => (kind === 'xirr' ? xirrText(r?.xirr) : signedPct(rateValue(r, kind)));

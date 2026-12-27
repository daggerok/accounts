/// <reference lib="esnext" />
import { perYear } from '../../shared/typed-columns';
import { ALL, UNKNOWN_CHOICE, choiceOf, type CalPayment, type Status } from '../app/dividend-calendar';
import { pct, usd } from '../app/format';
import { REGULAR, SPECIAL } from '../app/payout-type';
import { t } from '../app/i18n';

// a status keeps one look in the bars, the tiles, the compact days and the lists: received grey, declared the brand colour, estimated the brand colour lighter
export const BAR: Record<Status, string> = { received: 'bg-slate-400 dark:bg-slate-500', declared: 'bg-brand', estimated: 'bg-brand/40' };
export const EDGE: Record<Status, string> = { received: 'border-slate-400 dark:border-slate-500', declared: 'border-brand', estimated: 'border-brand/40' };
// an ex-dividend date is not a payment: no fill, a dashed frame all round
export const EX_MARK = 'border border-dashed border-brand';
export const statusName = (s: Status): string => (s === 'received' ? t('Received') : s === 'declared' ? t('Declared') : t('Estimated'));

/** a type as people read it: Fidelity's own word when it is neither Regular nor Special */
export const typeName = (type: string): string => (type === ALL ? t('All') : type === REGULAR ? t('Regular') : type === SPECIAL ? t('Special') : choiceOf(type) === UNKNOWN_CHOICE ? t('Unknown') : type);
export const typeTip = (type: string): string => {
  if (type === ALL) return t('Payments of every type');
  if (type === REGULAR) return t('The usual dividend that repeats on a schedule. Example: a company pays $1 per share every quarter. Choose it to see the income you can expect again. Estimated payments count here, because they are the regular dividend repeated by its frequency');
  if (type === SPECIAL) return t('A one-time extra payment, often after a very good year. Example: $10 per share once, next to the usual $1 every quarter. Choose it to see what will probably not come again; it is never repeated in the estimates');
  if (type === UNKNOWN_CHOICE) return t("Payments whose type is not proven: Fidelity's dividend history has no dividend of this ticker on that day, or the script has not read it yet. Example: the interest-like dividend of a cash fund. Choose it to see what the other two filters leave out");
  return t('A type Fidelity names itself, neither Regular nor Special');
};
const OFTEN: Record<number, () => string> = { 52: () => t('Weekly'), 12: () => t('Monthly'), 4: () => t('Quarterly'), 2: () => t('Semi-annually'), 1: () => t('Annually') };
/** a frequency as people read it: Fidelity's own word when it is not one we know */
export const frequencyName = (f: string): string => (f === ALL ? t('All') : choiceOf(f) === UNKNOWN_CHOICE ? t('Unknown') : OFTEN[perYear(f)]?.() ?? f);
export const frequencyTip = (f: string): string => {
  if (f === ALL) return t('Payers of every frequency');
  if (f === UNKNOWN_CHOICE) return t('Fidelity gives no frequency: mostly tickers you no longer hold. Choose it to see their old payments');
  const n = perYear(f);
  return n ? t('Only what pays {n} times a year. Example: $120 a year comes as {n} payments of ${each}. Choose it to see how even this part of your income is', { n, each: (120 / n).toFixed(2) }) : f;
};

/** the tooltip of a payment: the name, the money, the type with what it rests on, the frequency and the yield */
export const payTip = (p: CalPayment): string => [
  p.description || p.symbol,
  `${statusName(p.status)}: ${usd(p.usd)}`,
  `${t('Type')}: ${typeName(p.type)}`,
  p.status === 'estimated' ? t('Nobody announced this payment yet: it is the regular dividend repeated by its frequency, so its type is Regular only for that reason') : '',
  `${t('Frequency')}: ${frequencyName(p.frequency)}`,
  p.rate !== undefined ? `${t('Yield')}: ${pct(p.rate)}` : '',
].filter(Boolean).join('\n');

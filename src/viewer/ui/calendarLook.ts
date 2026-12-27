/// <reference lib="esnext" />
import type { Status } from '../app/dividend-calendar';
import { t } from '../app/i18n';

// a status keeps one look in the bars, the tiles, the compact days and the lists: received grey, declared the brand colour, estimated the brand colour lighter
export const BAR: Record<Status, string> = { received: 'bg-slate-400 dark:bg-slate-500', declared: 'bg-brand', estimated: 'bg-brand/40' };
export const EDGE: Record<Status, string> = { received: 'border-slate-400 dark:border-slate-500', declared: 'border-brand', estimated: 'border-brand/40' };
// an ex-dividend date is not a payment: no fill, a dashed frame all round
export const EX_MARK = 'border border-dashed border-brand';
export const statusName = (s: Status): string => (s === 'received' ? t('Received') : s === 'declared' ? t('Declared') : t('Estimated'));

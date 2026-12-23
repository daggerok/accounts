/// <reference lib="esnext" />
import { t } from '../app/i18n';

/** a long table is drawn in steps of this many rows */
export const PAGE_ROWS = 100;

// The button under a long table that draws the next rows (Top dividend stocks, Look-through); nothing once every row is drawn
export function MoreRows({ shown, of, onMore, name }: { shown: number; of: number; onMore: () => void; name: string }) {
  if (shown >= of) return null;
  return <button type="button" className="self-start rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300" onClick={onMore} {...{ [`data-${name}-more`]: true }}>{t('Show more')}</button>;
}

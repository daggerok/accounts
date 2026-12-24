/// <reference lib="esnext" />
import { t } from '../app/i18n';
import type { RealizedView } from '../app/realized-view';
import { siteDate } from '../app/format';

// What the Realized gains card of Taxes and the Closed page share (rules/reusable-components.md)

// the script that reads the closed positions (userscript 0.1.150)
export const SCRIPT_WITH_REALIZED = '0.1.150';

/** the line a view with no rows says (null while it has rows) */
export function realizedEmpty(view: RealizedView, year: string): string | null {
  if (view.state === 'no-store') return t('Update the script to {version} and open Fidelity Positions once', { version: SCRIPT_WITH_REALIZED });
  if (view.state === 'not-read') return t('Closed positions of {year} are not read yet: open Fidelity Positions once', { year });
  if (view.state !== 'empty') return null;
  return view.period === 'YTD' ? t('No closed positions in {year}', { year })
    : view.period === 'All' ? t('No closed positions read')
      : t('Nothing sold from {from} to {to}', { from: siteDate(view.from), to: siteDate(view.to) });
}

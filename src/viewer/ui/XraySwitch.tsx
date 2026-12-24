/// <reference lib="esnext" />
import { pct, usd } from '../app/format';
import { t } from '../app/i18n';
import { setPrefs } from '../app/prefs';
import type { Xray } from '../app/xray';
import { animate } from './animate';
import { Switch } from './Switch';
import { usePref } from './useStore';

// The X-ray switch of the allocation cards (app/xray.ts), one saved choice for all of them, and the lines under a chart that
// say what is not expanded. `disabled`: a cut that is not by securities (Tax treatment)
export function XraySwitch({ disabled = false }: { disabled?: boolean }) {
  const on = usePref('xray');
  return (
    <span className="inline-flex" title={disabled ? t('Tax treatment is about the accounts, not the securities: X-ray changes nothing here') : t('X-ray: every fund is replaced by the securities it holds, at the weights the ETF brands publish, so a stock counts what you hold directly plus your part of each fund. One switch for all allocation cards')} data-xray-switch>
      <Switch checked={on} disabled={disabled} onChange={(v) => animate(() => setPrefs({ xray: v }))} className="whitespace-nowrap text-xs font-medium text-slate-600 dark:text-slate-300" trackClassName={on ? 'text-brand' : ''}>{t('X-ray')}</Switch>
    </span>
  );
}

function coverage(v: Xray): string {
  if (!v.funds) return t('No funds in the shown accounts: nothing to look through');
  if (v.failed) return t('The holdings of your funds could not be read, so every fund stays a fund. The next try is in 10 minutes');
  if (v.atLeast) return t('{n} of {m} funds expanded. Not expanded: {x} ({q} of the portfolio), so the share of a company is a lower bound', { n: v.expanded, m: v.funds, x: usd(v.left), q: pct(v.total ? (v.left / v.total) * 100 : 0) });
  return t('{n} of {m} funds expanded', { n: v.expanded, m: v.funds });
}

export function XrayNote({ view }: { view: Xray }) {
  return (
    <div className="text-xs text-muted" data-xray-note>
      <p>{coverage(view)}</p>
      {view.noSectors && <p>{t('The sectors of the Stocks app could not be read: a company you hold only through funds has no sector until the next read')}</p>}
      {view.skipped < 0 && <p>{t('Left out, as on Defunds: positions with a negative value, {x}', { x: usd(view.skipped) })}</p>}
    </div>
  );
}

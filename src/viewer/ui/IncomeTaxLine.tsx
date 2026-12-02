/// <reference lib="esnext" />
import { pct, usd } from './format';

/**
 * One line of an Income tile's tax split (app/income-tax.ts): the words, the dollars and, when there is a whole to
 * compare with, the share of it; `sub` lines (the parts of Taxable) are indented under it; `--` until the history is read
 */
export function IncomeTaxLine({ name, usd: dollars, share, hint, sub, line }: { name: string; usd: number | null; share?: number | null; hint: string; sub?: boolean; line: string }) {
  return (
    <div className={`text-xs text-slate-500 dark:text-slate-400 ${sub ? 'pl-3' : ''}`} title={hint} data-income-tax={line}>
      {name}: <span className={`num ${sub ? '' : 'font-medium text-slate-700 dark:text-slate-200'}`}>{dollars === null ? '--' : usd(dollars)}</span>
      {dollars !== null && share !== undefined && share !== null && <span className="num"> ({pct(share)})</span>}
    </div>
  );
}

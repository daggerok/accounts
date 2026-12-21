/// <reference lib="esnext" />
import type { MemberRow } from '../app/categories';
import { pct, usd } from '../app/format';
import { t } from '../app/i18n';
import { Card } from './Card';
import { CardRow } from './CardRow';
import { rowColor } from './Donut';
import { Empty } from './Empty';
import { ExportButton } from './ExportButton';
import { FillBar } from './FillBar';
import { GainLoss } from './GainLoss';
import { HoldingsDonut } from './HoldingsDonut';
import { SymbolBadge } from './SymbolBadge';

// One category of the Categories page opened (owner 2026-12-21, after Snowball): "Portfolio / <Category>" with a Back
// button, the donut over the category's securities and a row each: ticker, shares, Value over Invested, Gain and the
// share inside the category with a bar in the donut's colour. The grouping is app/categories.ts members(), this only draws
export function CategoryDetail({ name, rows, onBack, onExport }: { name: string; rows: MemberRow[]; onBack: () => void; onExport: () => void }) {
  const back = <button type="button" className="text-xs text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white" onClick={onBack} data-categories-back>← {t('Back')}</button>;
  return (
    <CardRow cols="lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" page="category-detail" pageValue={name} className="-mb-4 lg:-mb-6">
      <Card id="category-donut" title={name}>
        {rows.length ? <HoldingsDonut slices={rows.map((r) => ({ name: r.symbol, value: r.value, pct: r.pct }))} /> : <Empty text={t('No securities in this category')} name="category" />}
      </Card>
      <Card id="category-rows" title={`${t('Portfolio')} / ${name}`} lead={back} tools={rows.length ? <ExportButton name="categories" onClick={onExport} /> : undefined}>
        {rows.length ? (
          <table className="w-full text-sm [&_td]:py-1.5 [&_th]:py-1.5" data-category-table>
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-muted dark:border-slate-700">
                <th className="font-medium">{t('Symbol')}</th><th className="text-right font-medium">{t('Shares')}</th>
                <th className="text-right font-medium">{t('Value')} / {t('Invested')}</th><th className="text-right font-medium">{t('Gain')}</th><th className="w-1/4 pl-4 font-medium">{t('Allocation')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.symbol} data-row-key={r.symbol} className="border-b border-slate-100 dark:border-slate-800">
                  <td><span className="flex items-center gap-2"><SymbolBadge symbol={r.symbol} color={rowColor(i, rows.length)} /><span><span className="font-medium">{r.symbol}</span><span className="block max-w-[14rem] truncate text-xs text-muted">{r.description}</span></span></span></td>
                  <td className="num text-right">{r.quantity === null ? '--' : r.quantity.toLocaleString('en-US', { maximumFractionDigits: 4 })}</td>
                  <td className="num text-right">{usd(r.value)}<div className="text-xs text-muted">{usd(r.invested)}</div></td>
                  <td className="text-right">{r.gain === null ? <span className="num text-muted">--</span> : <GainLoss usd={r.gain} pct={r.gainPct} />}</td>
                  <td className="pl-4"><span className="num text-muted">{pct(r.pct)}</span><FillBar className="mt-1" pct={Math.max(1, r.pct)} color={rowColor(i, rows.length)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <Empty text={t('No securities in this category')} name="category" />}
      </Card>
    </CardRow>
  );
}

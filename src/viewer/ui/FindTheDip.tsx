/// <reference lib="esnext" />
import { rightCols } from '../app/head-align';
import { useMemo } from 'react';
import type { Account, Dataset } from '../../shared/model';
import type { TxnStore } from '../../shared/transactions';
import type { TypedColumn } from '../../shared/typed-columns';
import { pickTab } from '../app/alloc-tab';
import { closes } from '../app/data';
import { positionsIn } from '../app/derive';
import { DIP_WINDOWS, dipBars, dipRows, priceDay, withAllocation, type DipRow, type DipWindow } from '../app/dip';
import { signedPct, siteDate, tone, usd } from '../app/format';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { trCloseOn, trIndex, trSeries } from '../app/total-return';
import { animate } from './animate';
import { BarRows } from './BarRows';
import { Card } from './Card';
import { PAGE_END } from './CardRow';
import { Empty } from './Empty';
import { Pills } from './Pills';
import { RowCells } from './RowCells';
import { Switch } from './Switch';
import { TickerButton } from './TickerButton';
import type { HeadColumn } from './TypedHead';
import { usePrefs, useStore } from './useStore';
import { ZoomTable } from './ZoomTable';
import { memoWords, useMemoWords } from './memoWords';

// The Find the Dip page (owner 2026-12-21, after Snowball): the held securities against their moving average of the daily
// close, the lowest first, and a searchable table of the price against the 10, 50, 100 and 200 day averages. The closes
// are the ones the app already keeps for the tickers of the transactions (the sheet tab fidelity_price_closes); a security with none, or with
// fewer than a window needs, shows "--" there, never a made-up average
const windowName = (w: DipWindow): string => t('{n} days', { n: w });
const HIDES = ['off', 'on'] as const;
type Col = TypedColumn<DipRow> & HeadColumn;
const DIP_COLS = (): Col[] => rightCols(['price', ...DIP_WINDOWS.map((w) => `vs${w}`)], [
  { key: 'symbol', label: t('Asset'), text: (r) => `${r.symbol} ${r.description}` },
  { key: 'price', label: t('Current price'), text: (r) => usd(r.price), value: (r) => r.price },
  ...DIP_WINDOWS.map((w): Col => ({ key: `vs${w}`, label: t('Current vs {n}D SMA', { n: w }), text: (r) => signedPct(r.vs[w]), value: (r) => r.vs[w], main: w === 200 })),
]);const tip = (r: DipRow & { pct: number }, w: DipWindow): string => [r.description || r.symbol, `${t('Current price')}: ${usd(r.price)}`, `${t('Average price')}: ${usd(r.sma[w])}`, `${t('Current vs average')}: ${signedPct(r.pct)}`].join('\n');

export const FindTheDip = memoWords(function FindTheDip({ ds, accounts, store }: { ds: Dataset; accounts: Account[]; store: TxnStore | null }) {
  const pr = usePrefs('allocTab');
  const stored = useStore(closes);
  const save = (key: string) => (v: string) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, [key]: v } }));
  const w = pickTab(DIP_WINDOWS.map(String), pr.allocTab['dip-window'] ?? '100') as string;
  const window = Number(w) as DipWindow;
  const hide = pickTab(HIDES, pr.allocTab['dip-hide']) === 'on';
  const ps = useMemo(() => positionsIn(ds, accounts), [ds, accounts]);
  const index = useMemo(() => trIndex(store?.rows ?? []), [store]);
  const closeOf = useMemo(() => trCloseOn(stored, index), [stored, index]);
  const all = useMemo(() => dipRows(ps, (s) => (closeOf.trusted?.(s) === false ? undefined : trSeries(stored, s)), (p) => priceDay(p, ds.builtAt)), [ps, stored, closeOf, ds.builtAt]);
  const rows = useMemo(() => withAllocation(all, hide), [all, hide]);
  const bars = useMemo(() => dipBars(rows, window), [rows, window]);
  const cols = useMemoWords(() => DIP_COLS(), []);
  const top = bars.reduce((m, b) => Math.max(m, Math.abs(b.pct)), 0) || 1;
  const noCloses = t('Needs the daily closes: update the script (the button in the navbar), then open Fidelity once');
  const switchHide = <Switch checked={hide} onChange={(on) => save('dip-hide')(on ? 'on' : 'off')} className="whitespace-nowrap text-xs font-medium text-slate-600 dark:text-slate-300" trackClassName={hide ? 'text-brand' : ''}>{t('Hide no allocation')}</Switch>;
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-x-4 lg:gap-x-6 ${PAGE_END}`} data-find-the-dip>
      <Card id="dip-bars" title={t('Current vs SMA')} titleHint={t('The price of each held security against the simple average of its last daily closes, in percent: red below the average, green above. The lowest come first; the window is the number of days. A security with fewer closes than the window has no bar')}
        lead={<Pills items={DIP_WINDOWS.map(String)} value={w} label={t('Window')} labelOf={(x) => windowName(Number(x) as DipWindow)} onChange={save('dip-window')} />}
        tools={switchHide}>
        {bars.length ? (
          <BarRows name="dip-bars" rows={bars.map((b) => ({ key: b.symbol, label: b.symbol, symbol: b.symbol, note: tip(b, window), text: <span className={tone(b.pct)}>{signedPct(b.pct)}</span>, pct: (Math.abs(b.pct) / top) * 100, negative: b.pct < 0, color: b.pct < 0 ? 'var(--loss)' : 'var(--gain)' }))} />
        ) : <Empty text={rows.length ? noCloses : t('No positions')} name="dip-bars" />}
      </Card>
      <Card id="dip-table" title={t('Price against the averages')} titleHint={t('The last price against the 10, 50, 100 and 200 day simple averages of the daily close; "--" where the stored closes do not cover the window or end over a week before the price. The Hide no allocation switch above applies here too')}>
        {rows.length ? (
          <ZoomTable cols={cols} rows={rows} name="dip-table" className="w-full whitespace-nowrap text-sm [&_td]:px-2 [&_td]:py-1.5"
            row={(r, shown) => (
              <tr key={r.symbol} data-row-key={r.symbol} className="border-t border-slate-100 dark:border-slate-800">
                <RowCells cols={shown} cells={{
                  symbol: <td className="max-w-[18rem]"><div className="font-semibold"><TickerButton symbol={r.symbol} p={r.p} /></div><div className="truncate text-xs text-muted" title={r.description}>{r.description}</div></td>,
                  price: <td className="num text-right">{usd(r.price)}</td>,
                  ...Object.fromEntries(DIP_WINDOWS.map((x) => [`vs${x}`, <td className={`num text-right ${tone(r.vs[x])}`} title={r.staleEnd ? t('The stored closes end on {date}: too old for an average', { date: siteDate(r.staleEnd) }) : r.sma[x] === null ? undefined : `${t('Average price')}: ${usd(r.sma[x])}`}>{signedPct(r.vs[x])}</td>])),
                }} />
              </tr>
            )} />
        ) : <Empty text={t('No positions')} name="dip-table" />}
      </Card>
    </div>
  );
});

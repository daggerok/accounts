/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { Dataset, Position } from '../../shared/model';
import { sweepText } from '../../shared/price-candles';
import { heldSymbols } from '../app/feeds';
import { lang, t } from '../app/i18n';
import { CANDLES, candleToday, withCandles } from '../app/price-candles';
import { pulseKey, type PulseMark } from '../app/pulse';
import { sweepLists, type SweepLine } from '../app/sweeps-view';
import { Card } from './Card';
import { Empty } from './Empty';
import { SweepsTable } from './SweepsTable';
import { Tickers } from './Tickers';
import { useFeed } from './useFeed';
import { useStore } from './useStore';

// The Sweeps card of the Summary (owner 2026-12-07, plan swing-low-screener), right after Near a 52-week high or low: the
// held symbols whose last closed candle swept a level and closed back (app/sweeps-view.ts), "Take profit" then "Buy the
// dip", each ticker with its chips, the strongest first; ⤢ the table with the levels and the holdings (SweepsTable). The
// frame and both headings stay when nothing is swept. The candles are read while this card is on screen (useFeed, the
// same feed and cache as the Positions columns); the card glows when new candles or positions change what it lists
function List({ title, lines, empty, name }: { title: string; lines: SweepLine[]; empty: string; name: string }) {
  const chips = useMemo(() => new Map(lines.map((l) => [l.symbol, sweepText(l.list)] as [string, string])), [lines]);
  return (
    <div className="flex flex-col gap-1" data-sweeps-list={name}>
      <h3 className="text-xs font-medium text-slate-500 dark:text-slate-400">{title}</h3>
      {lines.length
        ? <Tickers ps={lines.map((l) => l.p)} tone="plain" title={title} after={(p) => <span className="text-xs text-slate-500 dark:text-slate-400"> {chips.get(p.symbol)}</span>} />
        : <Empty text={empty} />}
    </div>
  );
}

export function SweepsCard({ ds, ps }: { ds: Dataset; ps: Position[] }) {
  useStore(lang);
  const held = useMemo(() => heldSymbols(ds.positions), [ds.positions]);
  const state = useFeed(CANDLES, true, held);
  const today = candleToday();
  const lists = useMemo(() => sweepLists(withCandles(ps, state), today), [ps, state, today]);
  const shown = (ls: SweepLine[]) => ls.map((l) => [l.symbol, sweepText(l.list), l.list.map((s) => s.start)]);
  // a version part still empty is the feed loading: its first arrival after a page load does not glow (app/pulse.ts)
  const pulse: PulseMark = { key: pulseKey(shown(lists.sell), shown(lists.buy)), version: `${ds.builtAt}|${state ? state.loadedAt : ''}`, site: 'fidelity' };
  return (
    <Card id="sweeps" pulse={pulse} title={t('Sweeps')} titleHint={t('The last closed week, month, quarter or year went past the level of the one before and closed back: a high swept, consider taking part of the profit; a low swept, a buy-the-dip candidate')} expand={<SweepsTable lists={lists} />}>
      <div className="flex flex-col gap-3 text-sm">
        <List title={t('Take profit')} lines={lists.sell} name="sell" empty={lists.covered ? t('No swept high closed back below it') : t('No candles for the held symbols yet')} />
        <List title={t('Buy the dip')} lines={lists.buy} name="buy" empty={lists.covered ? t('No swept low closed back above it') : t('No candles for the held symbols yet')} />
      </div>
    </Card>
  );
}

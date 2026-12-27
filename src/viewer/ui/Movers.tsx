/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import type { TypedColumn } from '../../shared/typed-columns';
import { t } from '../app/i18n';
import { GainLossParts } from './GainLossParts';
import type { HeadColumn } from './TypedHead';
import { ZoomTable } from './ZoomTable';
import { signedPct, signedUsd } from '../app/format';
import { TickerButton } from './TickerButton';

// The top and bottom movers of the Summary: the card's lists and the lists of its ⤢ window
// each row has its own transition name, so on % and $ the rows glide to their new places; `at` keeps the card's and
// the big window's names apart (a name used twice cancels the whole transition). A table with no borders (owner
// 2026-11-24): tickers, names and values ("$ (%)" as one column) each aligned; the lists share one table so the top and
// the bottom line up too. The $ and the (%) are two columns, each right-aligned, the one the movers are sorted by last
// (owner 2026-12-17: "if we sort by $ then ... (+1.25%) +$12.30")
// `nameLast`: the big table of a phone, where today's change stands next to the ticker and the name is behind a swipe
const MoverRow = ({ p, at, by, nameLast = false }: { p: Position; at: 'card' | 'big'; by: 'pct' | 'usd'; nameLast?: boolean }) => {
  const name = <td className={`w-full max-w-0 truncate py-1 align-baseline text-xs text-muted ${nameLast ? 'pl-3' : ''}`} title={p.description}>{p.description}</td>;
  return (
  <tr data-fit-row data-row-key={p.symbol} style={{ viewTransitionName: `mv-${at}-${p.symbol.replace(/\W/g, '_')}` } as React.CSSProperties}>
    <td className="whitespace-nowrap py-1 pr-2 align-baseline font-semibold"><TickerButton symbol={p.symbol} p={p} /></td>
    {!nameLast && name}
    <GainLossParts as="td" usd={p.todayGl} pct={p.todayGlPct} last={by} classes={['py-1 pl-3 align-baseline', 'py-1 pl-1 align-baseline']} />
    {nameLast && name}
  </tr>
  );
};

export function Movers({ lists, at, by }: { lists: Position[][]; at: 'card' | 'big'; by: 'pct' | 'usd' }) {
  return (
    <table className="w-full text-sm" data-movers>
      {lists.map((list, i) => (
        <tbody key={i}>
          {i > 0 && list.length > 0 && <tr aria-hidden><td colSpan={4} className="h-3" /></tr>}
          {list.map((p) => <MoverRow key={p.symbol} p={p} at={at} by={by} />)}
        </tbody>
      ))}
    </table>
  );
}

// one list of the big movers window with the shared head: the change sorts and filters by what the % and $ switch shows
export function MoversBig({ list, by, pin }: { list: Position[]; by: 'pct' | 'usd'; pin?: 'left' | 'right' }) {
  // a phone shows the ticker and today's change whole, the name stays behind a swipe (app/phone-order.ts)
  const cols: (TypedColumn<Position> & HeadColumn)[] = [
    { key: 'symbol', label: t('Symbol'), text: (p) => p.symbol },
    { key: 'name', label: t('Name'), text: (p) => p.description },
    by === 'usd'
      ? { key: 'today', main: true, label: t("Today's"), span: 2, text: (p) => signedUsd(p.todayGl), value: (p) => p.todayGl, right: true }
      : { key: 'today', main: true, label: t("Today's"), span: 2, text: (p) => signedPct(p.todayGlPct), value: (p) => p.todayGlPct, right: true },
  ];
  return <ZoomTable cols={cols} rows={list} name="movers" pin={pin} row={(p, shown) => <MoverRow key={p.symbol} p={p} at="big" by={by} nameLast={shown[shown.length - 1]?.key === 'name'} />} />;
}

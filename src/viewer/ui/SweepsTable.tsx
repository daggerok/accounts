/// <reference lib="esnext" />
import { SWEEP_CHIPS, sweepText } from '../../shared/price-candles';
import type { TypedColumn } from '../../shared/typed-columns';
import { t } from '../app/i18n';
import type { SweepLine, SweepLists } from '../app/sweeps-view';
import { HOLDING_ROW, HoldingCells, LastPriceCell, SymbolCell, holdingCols, lastPriceCol, symbolCol } from './HoldingCells';
import { SWEEP_HINT, sweepTitle } from './LevelHints';
import { SweepChips } from './SweepChips';
import type { HeadColumn } from './TypedHead';
import { ZoomTable } from './ZoomTable';
import { signedPct, usd } from './format';

// The ⤢ table of the Sweeps card: Take profit and Buy the dip apart, one head for both (a sort or a filter works inside
// each), the strongest first until a column is sorted. Per symbol its chips, the level of the strongest chip, the close
// of the candle that swept it, the last price and how far it is from that level, then what is held
type Line = SweepLine & { sell: boolean };
const COLS = (): (TypedColumn<Line> & HeadColumn)[] => [
  symbolCol<Line>(),
  { key: 'sweep', label: 'Sweep', hint: SWEEP_HINT(), text: (r) => sweepText(r.list), rank: (r) => -r.rank, type: 'string', choices: SWEEP_CHIPS, match: 'contains' },
  { key: 'level', label: t('Level'), hint: t('The level the strongest chip swept: the highest or lowest daily close of the candle before'), text: (r) => usd(r.top.level), value: (r) => r.top.level },
  { key: 'close', label: t('Candle close'), hint: t('The close of the candle that swept the level and closed back'), text: (r) => usd(r.top.close), value: (r) => r.top.close },
  lastPriceCol<Line>(),
  { key: 'fromLevel', label: t('From the level'), hint: t('How far the last price is from that level: minus = under it'), text: (r) => signedPct(r.fromLevel), value: (r) => r.fromLevel },
  ...holdingCols<Line>(),
];

export function SweepsTable({ lists }: { lists: SweepLists }) {
  const rows: Line[] = lists.sell.map((l) => ({ ...l, sell: true })).concat(lists.buy.map((l) => ({ ...l, sell: false })));
  const cols = COLS();
  const section = (title: string, cls: string, part: Line[], name: string) => part.length > 0 && (
    <tbody data-sweeps-part={name}>
      <tr><td colSpan={cols.length} className={`px-2 pt-4 pb-1 text-sm font-semibold ${cls}`}>{title}</td></tr>
      {part.map((r) => (
        <tr key={r.symbol} className={HOLDING_ROW}>
          <SymbolCell r={r} />
          <td><SweepChips p={r.p} list={r.list} /></td>
          <td className="num text-right" title={sweepTitle(r.p, r.top)}>{usd(r.top.level)}</td>
          <td className="num text-right">{usd(r.top.close)}</td>
          <LastPriceCell r={r} />
          <td className="num text-right">{signedPct(r.fromLevel)}</td>
          <HoldingCells r={r} />
        </tr>
      ))}
    </tbody>
  );
  return (
    <ZoomTable cols={cols} rows={rows} name="sweeps-table" className="w-full whitespace-nowrap text-sm"
      body={(shown, noMatch) => (
        <>
          {section(t('Take profit'), 'text-[var(--brand-strong)]', shown.filter((r) => r.sell), 'sell')}
          {section(t('Buy the dip'), 'text-slate-600 dark:text-slate-300', shown.filter((r) => !r.sell), 'buy')}
          {noMatch && <tbody>{noMatch}</tbody>}
        </>
      )} />
  );
}

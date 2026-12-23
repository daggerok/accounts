/// <reference lib="esnext" />
import { memo, useMemo, useState } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { positionsIn } from '../app/derive';
import { pct, usd } from '../app/format';
import { lang, t } from '../app/i18n';
import { lookPositions, lookSlices, lookThrough, type Company, type CompanyVia, type FundLine, type FundStatus, type LookFund, type LookResult, type Overlap } from '../app/look-through';
import { LOOK, heldFunds } from '../app/look-through-feed';
import { AllocationCard } from './AllocationCard';
import { Card } from './Card';
import { PAGE_END } from './CardRow';
import { DataTable, type DataColumn } from './DataTable';
import { Empty } from './Empty';
import { MoreRows, PAGE_ROWS } from './MoreRows';
import { TickerButton } from './TickerButton';
import { useFeed } from './useFeed';
import { useStore } from './useStore';
import { useTypedTable } from './useTypedTable';
import { TickerText } from './TickerText';

// The Defunds page (plan etf-look-through, owner 2026-12-22): the funds of the shown Fidelity accounts expanded into
// the companies they hold (app/look-through.ts), read only while the page is open (app/look-through-feed.ts): what could be
// expanded, the companies held directly and through the funds, the overlap of the funds and the sectors
const NO_FUNDS: Record<string, LookFund> = {};
const NO_SECTORS: Record<string, string> = {};
const VALUE_FIRST = { key: 'value', dir: -1 } as const;
const TOTAL_FIRST = { key: 'total', dir: -1 } as const;
const OVERLAP_FIRST = { key: 'pct', dir: -1 } as const;

const statusName = (s: FundStatus): string => ({ ok: t('Expanded'), 'no-brand': t('Not in the 29 brands'), 'no-holdings': t('Holdings or weights not published'), failed: t('Could not be read in full') })[s];
const ticker = (symbol: string) => <span onClick={(e) => e.stopPropagation()}><TickerButton symbol={symbol} className="font-semibold" /></span>;
const oddSum = (n: number | null): boolean => n !== null && (n < 98 || n > 102);

const FUND_COLS = (): DataColumn<FundLine>[] => [
  { key: 'fund', label: t('Fund'), hint: t('A fund the shown accounts hold; a click on the ticker opens its charts'), text: (r) => r.symbol, cell: (r) => ticker(r.symbol) },
  { key: 'value', label: t('Value'), hint: t('What the shown accounts hold of the fund now'), text: (r) => usd(r.value), value: (r) => r.value, right: true },
  { key: 'asOf', label: t('Holdings as of'), hint: t('The date of the holdings as the brand publishes it; -- when it gives none'), text: (r) => r.asOf || '--' },
  { key: 'rows', label: t('Rows'), hint: t('How many rows of holdings the brand publishes, cash and derivatives included'), text: (r) => (r.status === 'ok' ? String(r.rows) : '--'), value: (r) => (r.status === 'ok' ? r.rows : undefined), type: 'number', right: true },
  { key: 'identified', label: t('Identified'), hint: t('The sum of the published weights of the rows read as securities; the rest is cash, derivatives and rows that cannot be identified'), text: (r) => pct(r.identifiedPct), value: (r) => r.identifiedPct ?? undefined, type: 'percent', right: true },
  { key: 'weights', label: t('Weights sum'), hint: t('The sum of every published weight of the fund; red when it is not between 98 and 102'), text: (r) => pct(r.weightSum), value: (r) => r.weightSum ?? undefined, type: 'percent', right: true, cell: (r) => <span className={oddSum(r.weightSum) ? 'loss' : ''}>{pct(r.weightSum)}</span> },
  { key: 'status', label: t('Status'), hint: t('Whether the holdings of the fund were read: a fund outside the 29 ETF brands, or one read only in part, is not expanded'), text: (r) => statusName(r.status), allowed: ['string'] },
];

const marksOf = (c: Company): Array<{ key: string; text: string; hint: string }> => [
  ...(c.isFund ? [{ key: 'fund', text: t('fund, not expanded'), hint: t('A fund inside your funds: funds are expanded one level only') }] : []),
  ...(c.joinedByTicker ? [{ key: 'joined', text: t('joined by ticker'), hint: t('Some brands publish no identifier, or one the others do not use; those rows were joined because both the ticker and the name are the same') }] : []),
  ...(c.byTickerOnly ? [{ key: 'only', text: t('no identifier'), hint: t('The brand publishes no identifier and no other row has this ticker and name: another row of the same company would stand apart') }] : []),
  ...(c.classes > 1 ? [{ key: 'classes', text: c.debt ? t('{n} securities of one issuer', { n: c.classes }) : t('{n} share classes', { n: c.classes }), hint: t('Different CUSIPs of one issuer, added up as one company') }] : []),
];

const COMPANY_COLS = (atLeast: boolean): DataColumn<Company>[] => [
  { key: 'company', label: t('Company'), hint: t('The tickers and the name; a click on the row shows the funds it comes through'), text: (c) => `${c.tickers.join(', ')} ${c.name} ${marksOf(c).map((m) => m.text).join(', ')}`, className: 'max-w-[20rem]', allowed: ['string'],
    cell: (c) => (
      <>
        {c.tickers.length > 0 && <div className="truncate font-semibold">{c.tickers.map((s, i) => (i === 0 ? <span key={s}>{ticker(s)}</span> : <span key={s}>, <TickerText symbol={s} /></span>))}</div>}
        <div className="truncate text-xs text-muted" title={c.name}>{c.name}</div>
        {marksOf(c).map((m) => <span key={m.key} className="mr-1 inline-block rounded-full bg-slate-100 px-2 text-[0.6875rem] text-slate-600 dark:bg-slate-800 dark:text-slate-300" title={m.hint} data-look-mark={m.key}>{m.text}</span>)}
      </>
    ) },
  { key: 'sector', label: t('Sector'), hint: t('The sector the Stocks app gives the ticker; a dash when it has none'), text: (c) => c.sector || '-', allowed: ['string'] },
  { key: 'direct', label: t('Direct'), hint: t('What the shown accounts hold of the company itself, not through a fund'), text: (c) => usd(c.direct), value: (c) => c.direct, right: true },
  { key: 'through', label: t('Through funds'), hint: t('The value of each fund times the published weight of the company in it; nothing is rescaled'), text: (c) => usd(c.through), value: (c) => c.through, right: true },
  { key: 'total', label: t('Total'), hint: t('Direct plus through funds, all the money that depends on this company'), text: (c) => usd(c.total), value: (c) => c.total, right: true },
  { key: 'share', label: atLeast ? t('Share of portfolio, at least') : t('Share of portfolio'), hint: t('Direct plus through funds, over everything the shown accounts hold. While some fund money is not expanded this is a lower bound'), text: (c) => pct(c.pct), value: (c) => c.pct, type: 'percent', right: true },
  { key: 'funds', label: t('Funds'), hint: t('How many of your expanded funds hold the company'), text: (c) => String(c.via.length), value: (c) => c.via.length, type: 'number', right: true },
];

const VIA_COLS = (): DataColumn<CompanyVia>[] => [
  { key: 'fund', label: t('Fund'), text: (v) => v.fund, cell: (v) => ticker(v.fund) },
  { key: 'weight', label: t('Weight in fund'), hint: t('The weight the brand publishes, several rows of the company added up'), text: (v) => pct(v.weight), value: (v) => v.weight, type: 'percent', right: true },
  { key: 'value', label: t('Your part'), hint: t('The value of the fund in the shown accounts times that weight'), text: (v) => usd(v.value), value: (v) => v.value, right: true },
];

const OVERLAP_COLS = (): DataColumn<Overlap>[] => [
  { key: 'a', label: t('Fund A'), text: (o) => o.a, cell: (o) => ticker(o.a) },
  { key: 'b', label: t('Fund B'), text: (o) => o.b, cell: (o) => ticker(o.b) },
  { key: 'common', label: t('Common companies'), hint: t('How many companies both funds hold'), text: (o) => String(o.common), value: (o) => o.common, type: 'number', right: true },
  { key: 'pct', label: t('Overlap by weight'), hint: t('The sum, over the common companies, of the smaller of the two weights'), text: (o) => pct(o.pct), value: (o) => o.pct, type: 'percent', right: true },
];

/** the funds one company comes through; its sort and filters are kept from one company to the next */
function Via({ rows }: { rows: CompanyVia[] }) {
  const language = useStore(lang);
  const cols = useMemo(() => VIA_COLS(), [language]);
  const table = useTypedTable(cols, rows, VALUE_FIRST, 'look-via');
  return rows.length ? <DataTable name="look-via" className="text-xs" cols={cols} table={table} keyOf={(v) => v.fund} /> : <Empty text={t('Held directly only: none of the expanded funds has it')} name="look-via" />;
}

function FundsCard({ r, loading }: { r: LookResult; loading: boolean }) {
  const language = useStore(lang);
  const cols = useMemo(() => FUND_COLS(), [language]);
  const table = useTypedTable(cols, r.funds, VALUE_FIRST, 'look-funds');
  const left = r.rest + r.notCovered;
  return (
    <Card id="look-funds" title={t('Funds looked through')} titleHint={t('Each fund of the shown accounts, whether the ETF brand apps publish its holdings, and how much of it was identified. What is not identified is never spread over the companies')}>
      {!r.funds.length ? <Empty text={t('No funds in the shown accounts: nothing to look through')} name="look-funds" />
        : loading ? <Empty text={t('Reading the holdings of your funds')} name="look-funds" />
          : (
            <>
              <div className="flex flex-col gap-1 text-sm">
                <p data-look-coverage>{t('Looked through {a} of {b} held in funds ({p}): {n} of {m} funds expanded', { a: usd(r.through), b: usd(r.fundsValue), p: pct(r.fundsValue ? (r.through / r.fundsValue) * 100 : 0), n: r.funds.filter((f) => f.status === 'ok').length, m: r.funds.length })}</p>
                {isLeft(r) && <p className="text-muted" data-look-left>{t('Not expanded: {x} ({q} of the portfolio) - rest of expanded funds {r}, funds not expanded {u}. Every share below counts only what was identified, so it is a lower bound', { x: usd(left), q: pct(r.total ? (left / r.total) * 100 : 0), r: usd(r.rest), u: usd(r.notCovered) })}</p>}
                {r.tickerJoins > 0 && <p className="text-muted" data-look-joins>{t('Rows joined by ticker and name: {n}. Their brand publishes no identifier, or one the others do not use', { n: r.tickerJoins })}</p>}
              </div>
              <DataTable name="look-funds-table" cols={cols} table={table} keyOf={(f) => f.symbol} />
            </>
          )}
    </Card>
  );
}

function CompaniesCard({ r }: { r: LookResult }) {
  const language = useStore(lang);
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_ROWS);
  const atLeast = isLeft(r);
  const cols = useMemo(() => COMPANY_COLS(atLeast), [atLeast, language]);
  const table = useTypedTable(cols, r.companies, TOTAL_FIRST, 'look-companies');
  const shown = table.rows.slice(0, limit);
  return (
    <Card id="look-companies" title={t('Companies, direct and through funds')} titleHint={t('Every company the shown accounts depend on: what is held directly plus your part of each fund. Cash, derivatives and rows that cannot be identified are never companies')}>
      {r.companies.length ? (
        <>
          <span className="text-xs text-muted" data-look-count>{t('Search result: {n}, rows displayed: {m}', { n: table.rows.length, m: shown.length })}</span>
          <DataTable name="look-companies-table" cols={cols} table={table} shown={shown} keyOf={(c) => c.key} onRow={(c) => setOpen(open === c.key ? null : c.key)}
            fold={{ open, of: (c) => <div className="bg-slate-50/60 px-2 pb-3 dark:bg-slate-800/30"><Via rows={c.via} /></div> }} />
          <MoreRows shown={shown.length} of={table.rows.length} onMore={() => setLimit(limit + PAGE_ROWS)} name="look" />
        </>
      ) : <Empty text={t('No companies to show')} name="look-companies" />}
    </Card>
  );
}

function OverlapCard({ r }: { r: LookResult }) {
  const language = useStore(lang);
  const cols = useMemo(() => OVERLAP_COLS(), [language]);
  const table = useTypedTable(cols, r.overlap, OVERLAP_FIRST, 'look-overlap');
  const expanded = r.funds.filter((f) => f.status === 'ok').length;
  return (
    <Card id="look-overlap" title={t('Fund overlap')} titleHint={t('For each pair of your expanded funds: the companies both hold and how much of the two funds is the same')}>
      {r.overlap.length ? <DataTable name="look-overlap-table" cols={cols} table={table} keyOf={(o) => `${o.a} ${o.b}`} /> : <Empty text={expanded < 2 ? t('Fewer than two expanded funds') : t('The expanded funds have no company in common')} name="look-overlap" />}
    </Card>
  );
}

/** some fund money is in no company (half a cent and up): the shares are a lower bound */
const isLeft = (r: LookResult): boolean => Math.abs(r.rest) >= 0.005 || r.notCovered >= 0.005;

/** the drawing alone: `loading` while the holdings are read for the first time, the companies wait for them */
export function LookThroughView({ result, loading }: { result: LookResult; loading: boolean }) {
  const language = useStore(lang);
  const tabs = useMemo(() => {
    const names = { none: t('No sector data'), rest: t('Rest of expanded funds'), notCovered: t('Funds not expanded'), cash: t('Cash'), funds: t('Funds') };
    return [{ key: 'through', name: t('Looked through'), slices: lookSlices(result, names, true) }, { key: 'held', name: t('As held'), slices: lookSlices(result, names, false) }];
  }, [result, language]);
  const waits = loading && result.funds.length > 0;
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-x-4 lg:gap-x-6 ${PAGE_END}`} data-look-through>
      <FundsCard r={result} loading={loading} />
      {!waits && <CompaniesCard r={result} />}
      {!waits && <OverlapCard r={result} />}
      {!waits && <AllocationCard id="look-sectors" tabs={tabs} />}
    </div>
  );
}

export const LookThrough = memo(function LookThrough({ ds, accounts }: { ds: Dataset; accounts: Account[] }) {
  const held = useMemo(() => heldFunds(ds.positions), [ds]);
  const state = useFeed(LOOK, true, held);
  const positions = useMemo(() => lookPositions(positionsIn(ds, accounts)), [ds, accounts]);
  const result = useMemo(() => lookThrough({ positions, funds: state?.funds ?? NO_FUNDS, sectors: state?.sectors ?? NO_SECTORS, fundTickers: new Set(state?.fundTickers ?? []) }), [positions, state]);
  return <LookThroughView result={result} loading={!state} />;
});

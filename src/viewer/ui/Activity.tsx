/// <reference lib="esnext" />
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { Account, Dataset } from '../../shared/model';
import type { TxnStore } from '../../shared/transactions';
import type { TypedColumn } from '../../shared/typed-columns';
import { ACTIVITY_PAGE, activityPeriods, cashLeft, distYields, earliestDay, securityKinds, type SecurityKind, inPeriod, nextPage, payLines, payParts, payTotals, shownActivityPeriod, type PayLine, type PayPart } from '../app/activity';
import { choicesOf } from '../../shared/choice-filter';
import { t } from '../app/i18n';
import { likelyMarks, paymentTaxOf, taxText, taxTone, taxTotals, type LikelyMark, type SymbolTax } from '../app/qualified';
import { TONE_CLASS } from './taxTone';
import { shelterOf } from '../../shared/tax';
import { prefs, setPrefs } from '../app/prefs';
import { ActivityPeriods } from './ActivityPeriods';
import { NoMatch, TypedHead, type HeadColumn } from './TypedHead';
import { ZOOM_HEAD } from './ZoomTable';
import { DASH, maskAccount, pct, qty, siteDate, usd } from './format';
import { useFill } from './useFill';
import { PHONE_QUERY, useMedia } from './useMedia';
import { useStore } from './useStore';
import { useTypedTable } from './useTypedTable';
import { usePulse } from './usePulse';
import { GutterScrollbars } from './GutterScrollbars';
import { pulseKey } from '../app/pulse';

// The Activity page (owner 2026-11-28): for now the dividends and the interest of the shown accounts, ONE line a
// payment: what was paid and, beside it, what it bought by DRIP (shares, price, dollars) or that it bought nothing. The
// lines of today are bold, older ones plain. Sorted and filtered like every table; the totals follow the filters
// `tax`: what the payment is for the taxes, never empty (app/qualified.ts). A payment of a tax-free or tax-deferred
// account drops Fidelity's mark, so the qualified and non-qualified dollars count the taxable accounts only. With no mark
// yet, `likely`: the mark of the last earlier marked payment of the ticker in the account (owner 2026-12-03, F21)
type Row = PayLine & { accountName: string; tax: SymbolTax; likely?: LikelyMark; distYield?: number; security?: SecurityKind };
const accountText = (r: Row): string => `${r.accountName} ${maskAccount(r.account)}`.trim();
const qualifiedText = (r: Row): string => taxText(r.tax, t);
// the day the likely mark comes from, in a tooltip of its own
const likelyHint = (r: Row): string | undefined => {
  if (!r.likely || (r.tax !== 'likelyYes' && r.tax !== 'likelyNo')) return undefined;
  const params = { symbol: r.symbol, date: siteDate(r.likely.from) };
  return r.tax === 'likelyYes'
    ? t("Likely qualified: Fidelity's tax info does not list this payment yet; the last earlier payment of {symbol} in this account that it marked, on {date}, was qualified", params)
    : t("Likely ordinary: Fidelity's tax info does not list this payment yet; the last earlier payment of {symbol} in this account that it marked, on {date}, was ordinary (non-qualified)", params);
};
const partText = (p: PayPart): string => (p === 'paid' ? t('Paid') : p === 'reinvested' ? t('Reinvested') : p === 'foreignTax' ? t('Foreign tax') : p === 'fee' ? t('ADR fee') : t('Left as cash'));
// Stock or Fund by ticker from Positions (app/activity.ts securityKinds), "--" for a ticker no account holds
const securityText = (r: Row): string => (r.security === 'stock' ? t('Stock') : r.security === 'fund' ? t('Fund') : DASH);
const kindText = (r: Row): string => (r.pending ? t('Pending dividend') : r.kind === 'interest' ? t('Interest') : t('Dividend'));
// Symbol first (owner 2026-11-28: "symbol I want to see first"; the default order is still by date, the newest first).
// Account and Type can be picked from a list by their names: the values are the ones the lines hold
export const COLS = (rows: Row[]): (TypedColumn<Row> & HeadColumn)[] => [
  { key: 'symbol', label: t('Symbol'), text: (r) => `${r.symbol} ${r.name}`.trim() },
  { key: 'account', label: t('Account'), text: accountText, choices: choicesOf(rows, accountText) },
  { key: 'date', label: t('Date'), text: (r) => siteDate(r.date) },
  { key: 'kind', label: t('Type'), text: kindText, choices: choicesOf(rows, kindText) },
  { key: 'security', label: t('Security type'), hint: t('Stock or Fund, by the ticker in Positions: Stock is a company share or a REIT, Fund is an ETF, a mutual fund or a money market fund. "--" when no account holds the ticker any more'), text: securityText, choices: choicesOf(rows, securityText) },
  { key: 'qualified', label: t('Qualified'), hint: t("What the payment is for the taxes. Qualified or Ordinary (non-qualified, taxed as ordinary income): as Fidelity's tax info lists the dividend (this year's are preliminary until the 1099). Tax-free: paid in a Roth or HSA account. Tax-deferred: paid in another retirement account. Pending: not paid yet. Interest: taxed as ordinary income. Likely qualified or Likely ordinary: Fidelity's tax info does not list it yet, the last earlier payment of the same ticker in the same account it marked was so (the tooltip gives its day); the real mark replaces it once read. No data: Fidelity's tax info does not list it yet and marked no earlier payment of the ticker in this account"), text: qualifiedText, choices: choicesOf(rows, qualifiedText) },
  // the position's distribution yield by ticker (app/activity.ts distYields), "--" for a ticker not held, sorted as 0
  { key: 'distYield', label: t('Dist. yield %'), hint: t("Fidelity's distribution yield of the ticker today, as the Dist. rate of Positions: the yearly payments as a share of the price. The same on every line of the ticker; \"--\" when no account holds it any more, sorted as 0"), text: (r) => pct(r.distYield), value: (r) => r.distYield ?? 0 },
  { key: 'amount', label: t('Paid'), hint: t('The dividend or the interest paid into the account, in the color of its tax mark: green tax-free, white qualified, orange ordinary'), text: (r) => usd(r.amount), value: (r) => r.amount },
  { key: 'dripShares', label: t('DRIP shares'), hint: t('The shares the payment bought by DRIP that day; empty: it bought none, the payment was too small or DRIP is off'), text: (r) => (r.drip ? qty(r.drip.shares) : ''), value: (r) => r.drip?.shares },
  { key: 'dripPrice', label: t('DRIP price'), hint: t('The price of a share in the DRIP buy, as Fidelity gives it; empty for an older small buy whose price cannot be worked out'), text: (r) => (r.drip ? usd(r.drip.price) : ''), value: (r) => r.drip?.price },
  // short heads, the tooltip says it all (owner 2026-12-05: "Drip shares, DRIP price and DRIP $", "tooltips will show all")
  { key: 'dripUsd', label: t('DRIP $'), hint: t("DRIP $: the dollars of the payment reinvested by DRIP, as Fidelity gives them: DRIP shares × DRIP price (the shares are shown to 0.001). Under it \"Foreign tax: $0.12\": what the source country of a foreign dividend kept, Fidelity's FOREIGN TAX PAID row of that ticker posted up to a week before; \"ADR fee: $0.03\": the depositary fee of an ADR, its FEE CHARGED row; \"Cash: $0.01\": what is left in the account, Paid less DRIP $ less the foreign tax and the fee. Across the DRIP cells: no DRIP, the payment less its foreign tax and fee stayed as cash. \"pending: not paid yet\" before the pay date"), text: (r) => (r.drip ? usd(r.drip.usd) : ''), value: (r) => r.drip?.usd },
];
const RIGHT = ['distYield', 'amount', 'dripShares', 'dripPrice', 'dripUsd'];
const CARD_PAD = 22; // the card's bottom padding and its borders: the rows end that far above the footer, the card at it

export const Activity = memo(function Activity({ ds, accounts, store, today }: { ds: Dataset; accounts: Account[]; store: TxnStore | null; today: string }) {
  const pr = useStore(prefs);
  const phone = useMedia(PHONE_QUERY);
  const box = useRef<HTMLDivElement>(null);
  const { fill } = useFill(box, undefined, 240, !!store);
  const names = useMemo(() => new Map(ds.accounts.map((a) => [a.number, a.name] as [string, string])), [ds.accounts]);
  const numbers = useMemo(() => new Set(accounts.map((a) => a.number)), [accounts]);
  const all = useMemo(() => payLines(store?.rows ?? [], numbers), [store, numbers]);
  // the pills grow with the history read for the shown accounts, any kind of row; a saved period not covered yet draws All
  const periods = useMemo(() => activityPeriods(earliestDay(store?.rows ?? [], numbers), today), [store, numbers, today]);
  const period = shownActivityPeriod(pr.activityPeriod, periods);
  const shelters = useMemo(() => new Map(ds.accounts.map((a) => [a.number, shelterOf(a)] as [string, ReturnType<typeof shelterOf>])), [ds.accounts]);
  // the likely marks look at every payment of the account, also those before the period shown
  const likely = useMemo(() => likelyMarks(all), [all]);
  const yields = useMemo(() => distYields(ds.positions), [ds.positions]);
  const kinds = useMemo(() => securityKinds(ds.positions), [ds.positions]);
  const rows = useMemo(() => inPeriod(all, period, today).map((l): Row => {
    const shelter = shelters.get(l.account) ?? null;
    const { qualified, ...rest } = l;
    const mark = likely.get(l.id);
    const distYield = yields.get(l.symbol);
    const security = kinds.get(l.symbol);
    return { ...rest, ...(qualified && !shelter ? { qualified } : {}), accountName: names.get(l.account) ?? '', tax: paymentTaxOf(l, shelter, mark), ...(mark ? { likely: mark } : {}), ...(distYield !== undefined ? { distYield } : {}), ...(security ? { security } : {}) };
  }), [all, likely, yields, kinds, period, today, names, shelters]);
  const cols = useMemo(() => COLS(rows), [rows]);
  const table = useTypedTable(cols, rows);
  // drawn a part at a time, more when the end comes into view (app/activity.ts nextPage): the search, the order and the
  // totals always cover every line, only the drawing is cut. A new search or order starts from the first part again
  const [drawn, setDrawn] = useState(ACTIVITY_PAGE);
  const found = table.rows.length;
  const key = `${period}|${JSON.stringify(table.control.filters)}|${table.control.sort?.key ?? ''}|${table.control.sort?.dir ?? ''}`;
  useEffect(() => { setDrawn(ACTIVITY_PAGE); box.current?.scrollTo?.({ top: 0 }); }, [key]);
  const more = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    const el = more.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((seen) => { if (seen.some((e) => e.isIntersecting)) setDrawn((n) => nextPage(n, found)); }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [found, drawn < found]);
  const money = useMemo(() => payParts(table.rows), [table.rows]);
  const byTax = useMemo(() => taxTotals(table.rows), [table.rows]);
  // the box glows when a new transactions read brought new payments (app/pulse.ts)
  const glowing = usePulse({ key: pulseKey(all.length, all[0]?.date, payTotals(all).paid), version: store?.at ?? '', site: 'fidelity' }, t('Activity'));
  const cell = (key: string) => `px-2 py-1.5 ${RIGHT.indexOf(key) >= 0 ? 'num text-right' : 'text-left'}`;
  return (
    <section className="card flex min-h-0 flex-col gap-3" data-activity data-pulse={glowing ? 'on' : undefined}>
      <div className="card-head flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-lg font-semibold" style={{ color: 'var(--brand)' }}>{t('Dividends and interest')}</h2>
        <span className="card-tools -my-1 ml-auto flex items-center gap-2">
          <ActivityPeriods periods={periods} value={period} onChange={(p) => setPrefs({ activityPeriod: p })} />
        </span>
      </div>
      {!store ? (
        <p className="text-sm text-slate-500 dark:text-slate-400" data-activity-empty>{t('Needs the transactions history: update the script (the button in the navbar), then open Fidelity once')}</p>
      ) : (
        <>
          {/* what the lines left by the filters add up to: only the parts that are not zero, the count always */}
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm" data-activity-totals>
            {money.map((x) => (
              <span key={x.part} data-activity-part={x.part}><span className="text-slate-500 dark:text-slate-400">{partText(x.part)}</span> <span className="num font-semibold">{usd(x.usd)}</span></span>
            ))}
            {/* the money by tax, every kind with money, in the tax colours of the app (app/qualified.ts taxTotals) */}
            {byTax.map((x) => (
              <span key={x.kind} className={TONE_CLASS[taxTone(x.kind)]} data-activity-tax={x.kind}>{x.kind === 'none' ? t('Undefined') : taxText(x.kind, t)} <span className="num font-semibold">{usd(x.usd)}</span></span>
            ))}
            <span className="text-slate-500 dark:text-slate-400">{t('{n} payments', { n: table.rows.length })}</span>
          </div>
          {/* the rows scroll in their own box that reaches the footer; on a phone the whole page scrolls instead */}
          <GutterScrollbars box={box} />
          <div ref={box} className="scrollbar-hidden -mx-2 min-h-0 overflow-auto" style={{ maxHeight: phone || fill === null ? undefined : fill - CARD_PAD }}>
            <table className="w-full text-sm" data-activity-table>
              <TypedHead cols={cols} control={table.control} className={`${ZOOM_HEAD} sticky top-0 z-[1]`} th="px-2 pt-2 pb-1 align-bottom font-medium" filterTh="min-w-[6.5rem] px-2 pb-2 font-normal" />
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {table.rows.slice(0, drawn).map((r) => (
                  // new ones stand out, as on Fidelity (owner 2026-11-28): paid today in bold; announced and not paid yet in
                  // bold on a tinted line, so they are seen at once ("not very pronounced" in bold alone)
                  <tr key={r.id} className={r.pending ? 'bg-amber-50 font-semibold dark:bg-amber-400/10' : r.date === today ? 'font-semibold' : ''} data-today={r.date === today ? 'yes' : undefined} data-pending={r.pending ? 'yes' : undefined}>
                    {/* a phone shows the ticker alone: the long name made every row four lines tall there */}
                    <td className={`${cell('symbol')} max-sm:whitespace-nowrap`}><span>{r.symbol}</span> <span className="text-xs font-normal text-slate-500 dark:text-slate-400 max-sm:hidden">{r.name}</span></td>
                    <td className={`${cell('account')} whitespace-nowrap`}>{r.accountName} <span className="text-xs font-normal text-slate-500 dark:text-slate-400" title={r.account}>{maskAccount(r.account)}</span></td>
                    <td className={`${cell('date')} whitespace-nowrap`}>{siteDate(r.date)}</td>
                    <td className={cell('kind')}>{kindText(r)}</td>
                    <td className={cell('security')} data-security={r.security}>{securityText(r)}</td>
                    <td className={`${cell('qualified')} whitespace-nowrap ${TONE_CLASS[taxTone(r.tax)]}`} data-tax={r.tax} title={likelyHint(r)}>{qualifiedText(r)}</td>
                    <td className={cell('distYield')} data-dist-yield>{pct(r.distYield)}</td>
                    <td className={`${cell('amount')} ${TONE_CLASS[taxTone(r.tax)]}`} data-paid-tone={taxTone(r.tax)}>{r.amount === undefined ? '' : `+${usd(r.amount)}`}</td>
                    {r.drip ? (
                      <>
                        <td className={cell('dripShares')}>+{qty(r.drip.shares)}</td>
                        <td className={cell('dripPrice')}>{usd(r.drip.price)}</td>
                        <td className={cell('dripUsd')}>{usd(r.drip.usd)}{r.foreignTax !== undefined && <span className="block text-xs font-normal text-slate-500 dark:text-slate-400" data-foreign-tax>{t('Foreign tax: {usd}', { usd: usd(r.foreignTax) })}</span>}{r.fee !== undefined && <span className="block text-xs font-normal text-slate-500 dark:text-slate-400" data-adr-fee>{t('ADR fee: {usd}', { usd: usd(r.fee) })}</span>}{cashLeft(r) > 0 && <span className="block text-xs font-normal text-slate-500 dark:text-slate-400" data-cash-left>{t('Cash: {usd}', { usd: usd(cashLeft(r)) })}</span>}</td>
                      </>
                    ) : (
                      // no DRIP: said once across the three cells, quietly
                      <td colSpan={3} className="px-2 py-1.5 text-right text-xs font-normal text-slate-500 dark:text-slate-400" data-no-drip>{r.pending ? t('pending: not paid yet') : [t('Cash: {usd}', { usd: usd(cashLeft(r)) })].concat(r.foreignTax !== undefined ? [t('Foreign tax: {usd}', { usd: usd(r.foreignTax) })] : [], r.fee !== undefined ? [t('ADR fee: {usd}', { usd: usd(r.fee) })] : []).join(' · ')}</td>
                    )}
                  </tr>
                ))}
                {/* the end of what is drawn: coming into view it asks for the next part */}
                {drawn < found && <tr ref={more} data-more><td colSpan={cols.length} className="px-2 py-2 text-center text-xs text-slate-500 dark:text-slate-400">{t('{n} of {total} shown, more as you scroll', { n: drawn, total: found })}</td></tr>}
                {table.rows.length === 0 && <tr><NoMatch span={cols.length} /></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
});

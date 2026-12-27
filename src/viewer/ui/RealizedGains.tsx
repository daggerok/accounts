/// <reference lib="esnext" />
import { rightCols } from '../app/head-align';
import { Fragment, useMemo, useState } from 'react';
import type { Account } from '../../shared/model';
import type { Shelter } from '../../shared/tax';
import type { TaxSummary } from '../../shared/tax-summary';
import type { TypedColumn } from '../../shared/typed-columns';
import { realized } from '../app/data';
import { DASH, maskAccount, qty, signedUsd, siteDate, tone, usd } from '../app/format';
import { t } from '../app/i18n';
import { setPrefs } from '../app/prefs';
import type { PulseMark } from '../app/pulse';
import { realizedFirst, realizedTotals, realizedView, type LotRow, type RealizedRow, type RealizedView } from '../app/realized-view';
import { Card } from './Card';
import { Empty } from './Empty';
import { QualifiedTag } from './QualifiedTag';
import { shownScale } from '../app/tax-periods';
import { TaxScale, rangeWords } from './PeriodScale';
import { realizedEmpty } from './realized-parts';
import type { HeadColumn } from './TypedHead';
import { usePrefs, useStore } from './useStore';
import { ZoomTable } from './ZoomTable';
import { TickerText } from './TickerText';
import { useMemoWords } from './memoWords';

// The Realized gains card of the Taxes page (plan closed-positions, owner 2026-12-18): what was sold in a period, the
// short-term and the long-term gain of each taxable account, one not-taxable number for a Roth or another sheltered
// account, checked against Fidelity's tax summary; ⤢ opens every closed position with its lots. The numbers come from
// app/realized-view.ts; this file only draws

const QUIET = 'text-slate-500 dark:text-slate-400';
const WARN = 'text-[var(--warn)]';
const termWord = (term: 'short' | 'long'): string => (term === 'short' ? t('Short-term') : t('Long-term'));
const shelterWord = (s: Shelter | null): string => (s === null ? t('Taxable') : s === 'free' ? t('Tax-free') : t('Tax-deferred'));
const SHELTER_HINT = (): string => t('Gains inside this account are not taxed when you sell. Fidelity\'s short-term and long-term split means nothing here');
const WASH_HINT = (): string => t('Fidelity\'s number: the part of the losses that cannot be deducted this year because the same security was bought again within 30 days. It is not added to or taken from the gains here');
/** a gain with its sign and its colour; a null is a dash */
const Gain = ({ v, className = '' }: { v: number | null; className?: string }) => <span className={`num whitespace-nowrap ${v === null ? '' : tone(v)} ${className}`}>{signedUsd(v)}</span>;
const ShelterTag = ({ shelter }: { shelter: Shelter }) => <QualifiedTag text={shelterWord(shelter)} hint={SHELTER_HINT()} tone={shelter === 'free' ? 'free' : 'plain'} />;

export function RealizedCard({ accounts, year, today, summary, mark }: { accounts: Account[]; year: string; today: string; summary?: TaxSummary; mark: (...parts: unknown[]) => PulseMark }) {
  const store = useStore(realized);
  const { realizedPeriod } = usePrefs('realizedPeriod');
  const first = useMemo(() => realizedFirst(store, accounts, year), [store, accounts, year]);
  const period = shownScale(realizedPeriod, first, year, today);
  const view = useMemo(() => realizedView(store, accounts, year, period, today, summary), [store, accounts, year, period, today, summary]);
  const scale = <TaxScale value={realizedPeriod} first={first} year={year} today={today} onChange={(p) => setPrefs({ realizedPeriod: p })} />;
  // the script reads the closed positions of this year and the one before (shared/realized.ts realizedYearsToRead)
  const older = view.state === 'not-read' && Number(year) < Number(today.slice(0, 4)) - 1;
  const empty = older ? t('Closed positions are read for this year and the one before only: none of {year}', { year }) : realizedEmpty(view, year);
  return (
    <Card id="tax-realized" title={t('Realized gains')} titleHint={t("What you sold in the period: Fidelity's closed positions and their lots. The sales of today alone: page Closed, Timeframe Today")}
      pulse={mark(view.taxable.total, view.sheltered.total, view.rows.length)} lead={scale} expand={<RealizedTable view={view} />}>
      <p className={`text-xs ${QUIET}`} data-realized-range>{rangeWords(view.from, view.to)}</p>
      {/* a period that reaches into a year not read: said, never shown as if it were whole */}
      {first !== null && view.from !== '' && first > view.from && <p className={`text-xs ${WARN}`} data-realized-short>{t('Closed positions are not read for all of this period')}</p>}
      {empty ? <Empty text={empty} name="tax-realized" /> : <RealizedBody view={view} />}
      {view.undated > 0 && <p className={`text-xs ${QUIET}`} data-realized-undated>{t('{n} positions have no lots, so no sold date: they count only in YTD and All', { n: view.undated })}</p>}
    </Card>
  );
}

function RealizedBody({ view }: { view: RealizedView }) {
  const { taxable, sheltered, check } = view;
  const washLines = taxable.lines.filter((l) => Math.abs(l.washShort ?? 0) + Math.abs(l.washLong ?? 0) > 0); // whole years only
  const many = taxable.lines.length > 1;
  return (
    <>
      {taxable.lines.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-2xs text-muted">{t('Taxable')}</p>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-x-3 text-sm" data-realized-taxable>
            <span />
            <span className="text-right text-2xs text-muted">{t('Short-term')}</span>
            <span className="text-right text-2xs text-muted">{t('Long-term')}</span>
            <span className="text-right text-2xs text-muted">{t('Total')}</span>
            {taxable.lines.map((l) => (
              <Fragment key={l.account.number}>
                <span className="col-span-4 min-w-0 truncate sm:col-span-1" title={maskAccount(l.account.number)}>{l.account.name}</span>
                <span className="sm:hidden" />
                <Gain v={l.shortTerm} className="text-right" /><Gain v={l.longTerm} className="text-right" /><Gain v={l.total} className="text-right" />
              </Fragment>
            ))}
            {many && (
              <>
                <span className="col-span-4 font-semibold sm:col-span-1">{t('Total')}</span>
                <span className="sm:hidden" />
                <Gain v={taxable.shortTerm} className="text-right font-semibold" /><Gain v={taxable.longTerm} className="text-right font-semibold" /><Gain v={taxable.total} className="text-right font-semibold" />
              </>
            )}
          </div>
          {washLines.map((l) => (
            <p key={l.account.number} className="text-xs text-muted" title={WASH_HINT()} data-realized-wash>
              {many && <>{l.account.name}: </>}{t('Wash sale loss disallowed: {amount}', { amount: usd(Math.abs(l.washShort ?? 0) + Math.abs(l.washLong ?? 0)) })}
            </p>
          ))}
        </div>
      )}
      {sheltered.lines.length > 0 && (
        <div className="flex flex-col gap-1" data-realized-free>
          <p className="text-2xs text-muted">{t('Not taxable')}</p>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-3 text-sm">
            {sheltered.lines.map((l) => (
              <Fragment key={l.account.number}>
                <span className="min-w-0 truncate" title={maskAccount(l.account.number)}>{l.account.name}</span>
                <ShelterTag shelter={l.shelter} />
                <Gain v={l.total} className="text-right" />
              </Fragment>
            ))}
            {sheltered.lines.length > 1 && (
              <>
                <span className="font-semibold">{t('Total')}</span><span />
                <Gain v={sheltered.total} className="text-right font-semibold" />
              </>
            )}
          </div>
        </div>
      )}
      {check && (
        <p className={`text-xs ${check.holds ? QUIET : WARN}`} data-realized-check={check.holds ? 'ok' : 'off'}
          title={t('The closed positions of the taxable accounts against short-term and long-term of Fidelity\'s tax summary of the year')}>
          {check.holds
            ? t('Short-term {short} and long-term {long}, as in Fidelity\'s tax summary', { short: usd(check.ours.shortTerm), long: usd(check.ours.longTerm) })
            : t('Closed positions: short-term {short}, long-term {long}. Fidelity\'s tax summary: {taxShort} and {taxLong}. A read may be behind, or a wash sale changed a number', { short: usd(check.ours.shortTerm), long: usd(check.ours.longTerm), taxShort: usd(check.fidelity.shortTerm), taxLong: usd(check.fidelity.longTerm) })}
        </p>
      )}
      {view.termOff > 0 && <p className={`text-xs ${WARN}`} data-realized-term-off>{t('{n} lots where Fidelity\'s term differs from the dates', { n: view.termOff })}</p>}
      {view.pending > 0 && <p className={`text-xs ${QUIET}`} data-realized-pending>{t('{n} positions wait for their lots', { n: view.pending })}</p>}
      {view.lotsOff > 0 && <p className={`text-xs ${QUIET}`} data-realized-lots-off>{t('{n} positions whose lots do not add up to Fidelity\'s totals', { n: view.lotsOff })}</p>}
    </>
  );
}

/** the lot's term: the word and the days held; a lot of a sheltered account has only the days; a term that differs from the dates is amber */
function LotTerm({ lot }: { lot: LotRow }) {
  const days = lot.days === null ? '' : t('{days} d', { days: lot.days });
  if (lot.term === null) return <>{days}</>;
  const other = lot.term === 'short' ? 'long' : 'short';
  return lot.termOff
    ? <span className={WARN} title={t('Fidelity counts this lot as {fidelity}, the dates say {dates}. Fidelity\'s term is used: a wash sale, a gift or an inheritance changes the holding period', { fidelity: termWord(lot.term), dates: termWord(other) })} data-lot-term-off>{termWord(lot.term)} {days}</span>
    : <>{termWord(lot.term)} {days}</>;
}

const LOT_NOTE = (r: RealizedRow): string | null => (r.lotsState === 'pending' ? t('Lots are not read yet') : r.lotsState === 'none' ? t('Fidelity gives no lots for this one') : r.lotsState === 'off' ? t('The lots do not add up to Fidelity\'s totals') : null);

const REALIZED_COLS = (rows: RealizedRow[]): (TypedColumn<RealizedRow> & HeadColumn)[] => rightCols(['quantity', 'cost', 'proceeds', 'shortTerm', 'longTerm', 'total'], [
  { key: 'symbol', label: t('Symbol'), text: (r) => `${r.symbol} ${r.description}` },
  { key: 'account', label: t('Account'), text: (r) => r.account.name, choices: Array.from(new Set(rows.map((r) => r.account.name))) },
  { key: 'tax', label: t('Tax'), text: (r) => shelterWord(r.shelter), choices: [t('Taxable'), t('Tax-free'), t('Tax-deferred')] },
  { key: 'sold', label: t('Sold'), text: (r) => siteDate(r.sold ?? undefined) },
  { key: 'quantity', label: t('Quantity'), text: (r) => qty(r.quantity), value: (r) => r.quantity },
  { key: 'cost', label: t('Cost basis'), text: (r) => usd(r.cost), value: (r) => r.cost },
  { key: 'proceeds', label: t('Proceeds'), text: (r) => usd(r.proceeds), value: (r) => r.proceeds },
  { key: 'shortTerm', label: t('Short-term'), text: (r) => signedUsd(r.shortTerm), value: (r) => r.shortTerm },
  { key: 'longTerm', label: t('Long-term'), text: (r) => signedUsd(r.longTerm), value: (r) => r.longTerm },
  { key: 'total', label: t('Total'), text: (r) => signedUsd(r.total), value: (r) => r.total },
]);
/** ⤢: every closed position of the period, the totals on top following the filters, a click opens its lots */
export function RealizedTable({ view }: { view: RealizedView }) {
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const cols = useMemoWords(() => REALIZED_COLS(view.rows), [view.rows]);
  const toggle = (key: string): void => setOpen((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const cell = 'num text-right';
  return (
    <ZoomTable cols={cols} rows={view.rows} name="realized-table" className="w-full whitespace-nowrap text-sm [&_td]:px-2 [&_td]:py-1.5" sort={{ key: 'sold', dir: -1 }}
      body={(shown, noMatch) => {
        const sums = realizedTotals(shown);
        return (
          <>
            <tbody data-realized-totals>
              {sums.taxable.count > 0 && (
                <tr className="border-t border-slate-200 font-semibold dark:border-slate-700" data-total-row="taxable">
                  <td>{t('Taxable')} <span className="text-xs font-normal text-muted">{sums.taxable.count}</span></td><td colSpan={4} />
                  <td className={cell}>{usd(sums.taxable.cost)}</td><td className={cell}>{usd(sums.taxable.proceeds)}</td>
                  <td className={cell}><Gain v={sums.taxable.shortTerm} /></td><td className={cell}><Gain v={sums.taxable.longTerm} /></td><td className={cell}><Gain v={sums.taxable.total} /></td>
                </tr>
              )}
              {sums.sheltered.count > 0 && (
                <tr className="border-t border-slate-200 font-semibold dark:border-slate-700" data-total-row="sheltered">
                  <td>{t('Not taxable')} <span className="text-xs font-normal text-muted">{sums.sheltered.count}</span></td><td colSpan={4} />
                  <td className={cell}>{usd(sums.sheltered.cost)}</td><td className={cell}>{usd(sums.sheltered.proceeds)}</td>
                  <td className={cell}>{DASH}</td><td className={cell}>{DASH}</td><td className={cell}><Gain v={sums.sheltered.total} /></td>
                </tr>
              )}
              {noMatch}
            </tbody>
            {shown.map((r) => {
              const isOpen = open.has(r.key);
              const note = LOT_NOTE(r);
              return (
                <tbody key={r.key} data-row-key={r.key} className="border-t border-slate-100 dark:border-slate-800">
                  <tr className="cursor-pointer" onClick={() => toggle(r.key)} data-realized-row={r.symbol}>
                    <td>
                      <div className="max-sm:flex max-sm:items-center">
                        <button type="button" aria-expanded={isOpen} aria-label={r.symbol} className="mr-1 inline-block w-3 flex-none text-xs text-muted outline-none keys-focus:text-brand" onMouseDown={(e) => e.preventDefault()}>{isOpen ? '▾' : '▸'}</button>
                        <span className="font-semibold" title={r.description}><TickerText symbol={r.symbol} /></span>
                      </div>
                    </td>
                    <td title={maskAccount(r.account.number)}>{r.account.name}</td>
                    <td>{r.shelter === null ? t('Taxable') : <ShelterTag shelter={r.shelter} />}</td>
                    <td className="num">{r.sold ? siteDate(r.sold) : DASH}</td>
                    <td className={cell}>{qty(r.quantity)}</td>
                    <td className={cell}>{usd(r.cost)}</td><td className={cell}>{usd(r.proceeds)}</td>
                    <td className={cell}><Gain v={r.shortTerm} /></td><td className={cell}><Gain v={r.longTerm} /></td><td className={cell}><Gain v={r.total} className="font-semibold" /></td>
                  </tr>
                  {isOpen && r.lots.map((l, i) => (
                    <tr key={i} className="text-xs text-muted" data-realized-lot>
                      <td className="pl-6">{t('Acquired {date}', { date: siteDate(l.acquired) })}</td>
                      <td><LotTerm lot={l} /></td>
                      <td />
                      <td className="num">{siteDate(l.sold)}</td>
                      <td className={cell}>{qty(l.quantity)}</td>
                      <td className={cell}>{usd(l.cost)}<div className="text-2xs">{l.costPerShare === null ? '' : t('@ {price}', { price: usd(l.costPerShare) })}</div></td>
                      <td className={cell}>{usd(l.proceeds)}<div className="text-2xs">{l.proceedsPerShare === null ? '' : t('@ {price}', { price: usd(l.proceedsPerShare) })}</div></td>
                      <td className={cell}>{l.term === 'short' ? <Gain v={l.gain} /> : DASH}</td>
                      <td className={cell}>{l.term === 'long' ? <Gain v={l.gain} /> : DASH}</td>
                      <td className={cell}><Gain v={l.gain} /></td>
                    </tr>
                  ))}
                  {isOpen && note && <tr className={`text-xs ${r.lotsState === 'off' ? WARN : 'text-muted'}`} data-realized-note><td className="pl-6" colSpan={10}>{note}</td></tr>}
                </tbody>
              );
            })}
          </>
        );
      }} />
  );
}

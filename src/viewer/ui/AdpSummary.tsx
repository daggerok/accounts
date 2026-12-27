/// <reference lib="esnext" />
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { adpFlows, adpHoldings, adpIn, adpSeries, adpTotals, daysProgress, type AdpStore } from '../../shared/adp/mykplan';
import { AdpHistoryTable } from './AdpHistoryTable';
import { ContributionRates } from './ContributionRates';
import { adpSlices, fundInfo } from '../app/adp-fund';
import { adpRows, adpShown, sourceTone, taxSlices, type AdpRow, type AdpSourceChip, type SourceKey } from '../app/adp-sources';
import { TONE_CLASS } from './taxTone';
import { t } from '../app/i18n';
import { setPrefs } from '../app/prefs';
import { shownSpans, spanBounds, type Span } from '../app/spans';
import { CARD_CHART_HEIGHT, PnlRows } from './BalanceChart';
import { BalanceCard } from './BalanceCard';
import { FactRow, ReturnFacts } from './BalanceHead';
import { returnFacts } from '../app/pnl';
import { Allocation, AllocationBig, ViewSwitch } from './Allocation';
import { Card } from './Card';
import { pulseKey, type PulseMark } from '../app/pulse';
import { qty, usd } from '../app/format';
import { SpanPills, spanName } from './SpanPills';
import { animate } from './animate';
import { usePrefs } from './useStore';
import { fitHeight, useFill, useFitColumn } from './useFill';
import { useMedia } from './useMedia';
import { memoWords, useMemoWords } from './memoWords';

// ADP Summary (owner 2026-11-30): the 401k at a glance, from the history the script reads on mykplan. The balance is
// the funds' value at the end of each month read and on the last price day (owner: the chart by month ends and today,
// no daily series); contributions by source, the dividends and earnings, the result, and the fund with its documents

// the totals over a full view's table, of the rows its filters leave
function HistoryTotals({ shown }: { shown: AdpRow[] }) {
  const totals = adpTotals(shown);
  return (
    <div className="mb-2 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm" data-adp-history-totals>
      {totals.mine !== 0 && <span><span className="text-muted">{t('My contributions')}</span> <span className="num font-semibold">{usd(totals.mine)}</span></span>}
      {totals.employer !== 0 && <span><span className="text-muted">{t('Employer')}</span> <span className="num font-semibold">{usd(totals.employer)}</span></span>}
      {totals.dividends !== 0 && <span><span className="text-muted">{t('Dividends and earnings')}</span> <span className="num font-semibold">{usd(totals.dividends)}</span></span>}
      <span className="text-muted">{t('{n} rows', { n: shown.length })}</span>
    </div>
  );
}

// `rest`: only the cards the Combined Summary cannot combine (Fund, Contributions, Tax allocation, Dividends and earnings,
// Fund allocation), in columns under it
// `fit`: drawn under another part of the page (Separate under Fidelity Summary), where the footer is far below the card
export const AdpSummary = memoWords(function AdpSummary({ store, hidden, today, rest: onlyRest, fit }: { store: AdpStore; hidden: readonly AdpSourceChip[]; today: string; rest?: boolean; fit?: boolean }) {
  const series = useMemo(() => adpSeries(store), [store]);
  // how far the daily table is: the hint of a W or M candle pill while the past days are read
  const progress = useMemoWords(() => ({ source: t('ADP 401k'), ...daysProgress(store) }), [store]);
  const holdings = useMemo(() => adpHoldings(store), [store]);
  const slices = useMemo(() => adpSlices(holdings), [holdings]);
  // the balance is the whole 401k (mykplan gives it per fund, not per source); the contributions and the earnings
  // follow the money sources chosen in the navbar (app/adp-sources.ts)
  const rows = useMemo(() => adpShown(store.rows, hidden), [store, hidden]);
  // each span's sums once (owner 2026-12-01: MTD QTD YTD 1Y All, each card shows the spans chosen on it)
  const sums = useMemo(() => new Map((['MTD', 'QTD', 'YTD', '1Y', 'All'] as const).map((s) => { const [from, to] = spanBounds(s, today); return [s, adpIn(rows, from, to)] as const; })), [rows, today]);
  const pr = usePrefs('adpContribSpans', 'adpIncomeSpans');
  const taxes = useMemoWords(() => taxSlices(sums.get('All')!, { roth: t('Roth'), pretax: t('Pre-tax'), employer: t('Employer') }, { free: t('Tax-free'), deferred: t('Tax-deferred') }), [sums]);
  const contribSpans = shownSpans(pr.adpContribSpans);
  // the full views of Contributions and of Dividends and earnings: every such row since the plan began, the newest first,
  // in the table of ADP Activity (owner 2026-12-02: "zoom contributions window ... a complete history in reverse order
  // down to very beginning", "same for dividends plate", "looks like we already have everything in ADP activity")
  const history = useMemo(() => adpShown(adpRows(store.rows), hidden), [store, hidden]);
  const contribRows = useMemo(() => history.filter((r) => r.kind === 'contribution'), [history]);
  const incomeRows = useMemo(() => history.filter((r) => r.kind === 'dividend'), [history]);
  const incomeSpans = shownSpans(pr.adpIncomeSpans);
  const chips = (key: 'adpContribSpans' | 'adpIncomeSpans') => <SpanPills place="right" value={pr[key]} label={t('Time spans of the card')} onChange={(v: Span[]) => animate(() => setPrefs({ [key]: v }))} />;
  // no balance read yet (a script before 0.1.51, or the first read still running): no $0.00 and -100%, a hint instead
  const read = series.length > 0;
  const value = read ? series[series.length - 1]!.value : 0;
  const asOf = read ? series[series.length - 1]!.date : store.through;
  // the money that came in or left (contributions, rollovers, withdrawals) up to the last balance: the gain sets it
  // aside, for the period line and the total alike (owner 2026-11-30: "yes, do it for adp, so we will see right logic")
  const flows = useMemo(() => adpFlows(store.rows), [store]);
  const invested = flows.reduce((sum, f) => (f.date <= asOf ? sum + f.net : sum), 0);
  const gain = Math.round((value - invested) * 100) / 100;
  // Total return = everything earned (the money put in set aside), Dividends = the fund's dividends and earnings of the
  // whole plan, Growth = the rest (app/pnl.ts), as on Fidelity Summary
  const dividends = useMemo(() => adpIn(store.rows, '0000-01-01', '9999-12-31').dividends, [store]);
  const facts = returnFacts(read ? { change: gain, pct: invested > 0 ? (gain / invested) * 100 : null } : null, dividends);
  const noBalance = t('The balance comes with the next read on mykplan');
  // each card glows when a new read of the 401k changed its numbers (app/pulse.ts)
  const mark = (...parts: unknown[]): PulseMark => ({ key: pulseKey(...parts), version: store.at, site: 'adp' });
  // on a wide screen the chart's card reaches down to the footer (owner 2026-12-01: "I want to see my chart takes whole
  // page high"): the chart takes what the card's head and period chips leave of the room (useFill); a narrower window
  // keeps the card's usual chart
  const wide = useMedia('(min-width: 1280px)');
  const left = useRef<HTMLDivElement>(null);
  const { fill } = useFill(left, wide);
  // under Fidelity (`fit`) the room to the footer depends on the scroll: the card is as tall as the column of cards on its
  // right, at most the window's room under the tabs bar, at least the card with its usual chart (fitHeight)
  const right = useRef<HTMLDivElement>(null);
  const beside = useFitColumn(right, wide && !!fit && !onlyRest);
  const [rest, setRest] = useState(0); // the card's height without its chart
  const target = beside ? fitHeight({ ...beside, least: rest + CARD_CHART_HEIGHT }) : fill;
  const tall = wide && target && rest ? Math.max(CARD_CHART_HEIGHT, target - rest) : undefined;
  useLayoutEffect(() => {
    const card = left.current?.firstElementChild as HTMLElement | null | undefined;
    if (!card || !wide) return;
    const r = Math.round(card.getBoundingClientRect().height - (tall ?? CARD_CHART_HEIGHT));
    if (Math.abs(r - rest) > 1) setRest(r);
  });
  return (
    // the chart on two thirds of the width, every other card one below another in the third (owner 2026-12-01: "for
    // chart we can take 2/3 of the columns ... all other plates ... one below another to the right"); a narrower window:
    // the chart on top, the rest in two columns or one under it
    <div className={onlyRest ? '-mb-4 lg:-mb-6' : '-mb-4 lg:-mb-6 xl:grid xl:grid-cols-3 xl:items-start xl:gap-6'} data-adp-summary={onlyRest ? 'rest' : ''}>
      {!onlyRest && <div ref={left} className="xl:col-span-2">
      {/* the same card as Fidelity Summary (ui/BalanceCard.tsx); no Today line: the 401k has month ends and the last price
          day, no daily values (owner 2026-11-30: "Today is not applicable for ADP, but for period is"); the period line is
          the gain without the money put in during it, All, YTD and the chosen one, the longest first (PnlRows). The facts are Fidelity's in
          the same rows: Total return, Growth, Dividends, Cost basis (what was put in) at the bottom; no Cash or Pending
          (owner: "cash is not applicable for 401k"), the read time in the tabs bar */}
      <BalanceCard id="adp-balance" titleHint={t('The value of the 401k with its gain or loss and the money put in, and the chart over the period you pick under it')} head="adp" pulse={mark(value, gain)} title={t('ADP 401k')}
        series={series} of="adpPeriod" flows={flows} empty={read ? undefined : noBalance} tall={tall} source={t('ADP 401k')} today={today} progress={progress} value={read ? usd(value) : '--'}
        lines={<PnlRows series={series} of="adpPeriod" flows={flows} />}
        facts={<>
          <ReturnFacts facts={facts} />
          <FactRow name={t('Cost basis')} hint={t('Contributions, rollovers and withdrawals up to the last balance')}>{usd(invested)}</FactRow>
        </>} />
      </div>}

      <div ref={right} className={`gap-4 md:columns-2 lg:gap-6 ${onlyRest ? 'xl:columns-3' : 'xl:columns-1'}`}>
      {/* the right column in the owner's order (2026-12-01, 2026-12-03): Fund, Contributions, Allocation by tax,
          Dividends and earnings, Allocation by fund. The fund held now, and its official documents (owner: "move plate
          fund on top"; its facts "is not allocation"); (owner: "official info from official site of that fund") */}
      {holdings.map((h) => {
        const info = fundInfo(h.fund);
        return (
          <Card key={h.fund} titleHint={t("The fund the 401k holds: units, the price of one unit and their value, with the links to the fund's official documents")} id={`adp-fund-${h.fund}`} pulse={mark(h.quantity, h.price, h.value)} title={t('Fund')}>
            <div className="flex flex-col gap-2 text-sm" data-adp-fund>
              <div className="font-medium">{info?.name ?? h.fund}</div>
              {info && <div className="text-xs text-muted">{t(info.kind)} · {t('tracks the {index}', { index: info.benchmark })} · ISIN {info.isin}</div>}
              {/* one row under its heads, to take less room (owner 2026-12-01: "header Units, Unit price and Value and then
                  next row is actual values") */}
              {/* a strip of three facts, not a table to compare down (one row): three equal thirds, the edges at the card's
                  edges like the money tables under it, Unit price in the very middle, each head aligned as its value (owner
                  2026-12-01: "make middle column be actually in middle", then asked UI/UX how it is better) */}
              <table className="w-full table-fixed whitespace-nowrap text-xs" data-adp-fund-row><colgroup><col className="w-1/3" /><col className="w-1/3" /><col className="w-1/3" /></colgroup><thead><tr className="text-muted [&>th]:font-normal">
                <th className="text-left">{t('Units')}</th><th className="text-center">{t('Unit price')}</th><th className="text-right">{t('Value')}</th>
              </tr></thead><tbody><tr className="num [&>td]:pt-0.5">
                <td className="text-left">{qty(h.quantity)}</td><td className="text-center">{usd(h.price)}</td><td className="text-right font-semibold">{usd(h.value)}</td>
              </tr></tbody></table>
              {info && <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">{info.docs.map((d) => <a key={d.url} href={d.url} target="_blank" rel="noreferrer" className="underline decoration-dotted hover:text-slate-900 dark:hover:text-slate-200">{t(d.label)}</a>)}</div>}
            </div>
          </Card>
        );
      })}

      {/* my contributions and the employer's: this month, quarter and year, the last year and since the plan began
          (owner 2026-11-30: "add this Q and this M"), the shortest first (owner: "use proper order MTD QTD YTD All time");
          the spans chosen on the chips at the right (owner 2026-12-01) */}
      <Card id="adp-contributions" titleHint={t('What you (Roth, Pre-tax) and your employer put into the 401k in each period. The chips choose the periods, the expand icon lists every contribution')} pulse={mark(Array.from(sums.values()))} title={t('Contributions')} lead={chips('adpContribSpans')}
        expand={<AdpHistoryTable rows={contribRows} resetKey={hidden.join()} name="adp-contributions-history" head={(shown) => <HistoryTotals shown={shown} />} />}>
        {(() => {
          const cols = contribSpans.map((s) => ({ k: s, name: spanName(s), v: sums.get(s)! }));
          type Sums = (typeof cols)[number]['v'];
          // a source's name in its tax colour (app/adp-sources.ts sourceTone), its hint says why
          const taxHint = (k: SourceKey) => (k === 'roth' ? t('Tax-free: the Roth money comes out with no tax') : t('Tax-deferred: taxed as ordinary income when taken out'));
          const line = (name: string, of: (v: Sums) => number, k?: SourceKey) => (
            <tr className={k ? '' : 'font-semibold'}><td className={k ? TONE_CLASS[sourceTone(k)] : ''} title={k ? taxHint(k) : undefined}>{name}</td>{cols.map((c) => <td key={c.k} className="num pl-3 text-right">{usd(of(c.v))}</td>)}</tr>
          );
          // a narrow card (a phone, a tablet's column, the third column) turns the table: the spans as rows, the sources as
          // columns, four sums a line fit 300 px (owner 2026-12-01: "make sure it will properly work on mobile, tablets");
          // the card's own width decides (a container query), not the window's
          const parts = [{ k: 'roth', name: t('Roth'), of: (v: Sums) => v.roth }, { k: 'pretax', name: t('Pre-tax'), of: (v: Sums) => v.pretax }, { k: 'employer', name: t('Employer'), of: (v: Sums) => v.employer }, { k: 'total', name: t('Total'), of: (v: Sums) => v.roth + v.pretax + v.employer }];
          return (
            <div className="@container">
            <div className="overflow-x-auto @max-md:hidden">
              <table className="w-full whitespace-nowrap text-sm" data-adp-contributions><thead><tr className="text-xs text-muted"><th className="text-left font-normal" />{cols.map((c) => <th key={c.k} className="pl-3 text-right font-normal">{c.name}</th>)}</tr></thead>
                <tbody className="[&_td]:py-0.5">
                  {line(t('Roth'), (v) => v.roth, 'roth')}
                  {line(t('Pre-tax'), (v) => v.pretax, 'pretax')}
                  {line(t('Employer'), (v) => v.employer, 'employer')}
                  {line(t('Total'), (v) => v.roth + v.pretax + v.employer)}
                </tbody></table>
            </div>
            <div className="overflow-x-auto @md:hidden">
              <table className="w-full whitespace-nowrap text-xs" data-adp-contributions-narrow><thead><tr className="text-muted"><th className="text-left font-normal" />{parts.map((p) => <th key={p.k} className={`pl-2 text-right font-normal ${p.k === 'total' ? '' : TONE_CLASS[sourceTone(p.k as SourceKey)]}`} title={p.k === 'total' ? undefined : taxHint(p.k as SourceKey)}>{p.name}</th>)}</tr></thead>
                <tbody className="[&_td]:py-0.5">
                  {cols.map((c) => <tr key={c.k}><td className="text-muted">{c.name}</td>{parts.map((p) => <td key={p.k} className={`num pl-2 text-right ${p.k === 'total' ? 'font-semibold' : ''}`}>{usd(p.of(c.v))}</td>)}</tr>)}
                </tbody></table>
            </div>
            {/* the rates of pay of the year so far from the ADP pay statements and the mykplan history (owner 2026-12-05) */}
            <ContributionRates rows={store.rows} hidden={hidden} today={today} />
            </div>
          );
        })()}
      </Card>

      {/* the money put in since the plan began by its tax advantage: my Roth money tax-free, my pre-tax money and the
          employer's tax-deferred (owner 2026-12-01: "what we have allocated from money perspective by tax advantage"); the
          sources chosen in the navbar */}
      <Card id="adp-tax" titleHint={t('How the 401k money is taxed when taken out: the tax-free Roth part against the tax-deferred pre-tax and employer money, by what was contributed')} pulse={mark(taxes)} title={t('Tax allocation')} tools={<ViewSwitch id="adp-tax" />} expand={<AllocationBig id="adp-tax" slices={taxes} />}>
        <Allocation id="adp-tax" slices={taxes} />
      </Card>

      {/* the fund's dividends and earnings, reinvested in it (the fund pays no cash), above Fund
          allocation (owner 2026-12-03: "move dividends to bottom", then "move Fund alloc. to the bottom") */}
      <Card id="adp-income" titleHint={t('Dividends and earnings the 401k fund paid in each period. The chips choose the periods, the expand icon lists every row')} pulse={mark(Array.from(sums.values()).map((v) => v.dividends))} title={t('Dividends and earnings')} lead={chips('adpIncomeSpans')}
        expand={<AdpHistoryTable rows={incomeRows} resetKey={hidden.join()} name="adp-income-history" head={(shown) => <HistoryTotals shown={shown} />} />}>
        <div className="flex flex-wrap justify-between gap-x-6 gap-y-3" data-adp-income>
          {incomeSpans.map((s) => ({ k: s, name: spanName(s), v: sums.get(s)!.dividends })).map((x) => (
            <div key={x.k} className="flex-auto"><div className="text-xs text-muted">{x.name}</div><div className="num text-xl font-semibold">{usd(x.v)}</div></div>
          ))}
        </div>
      </Card>

      {/* the funds held now as an allocation, a donut or bars like Fidelity's allocation cards (owner 2026-12-01: "rename
          Fund to allocation ... table and donut view") */}
      <Card id="adp-allocation" titleHint={t('The 401k value split between the funds it holds. The icon switches between a donut and bars')} pulse={mark(slices)} title={t('Fund allocation')} tools={<ViewSwitch id="adp-allocation" />} expand={<AllocationBig id="adp-allocation" slices={slices} />}>
        <Allocation id="adp-allocation" slices={slices} />
      </Card>

      </div>
    </div>
  );
});

/// <reference lib="esnext" />
import type { ReactNode } from 'react';
import { t } from '../app/i18n';
import type { returnFacts } from '../app/pnl';
import { GainLoss } from './GainLoss';
import { GainLossParts } from './GainLossParts';
import { signedUsd, tone, usd } from '../app/format';

// The head of a balance card, one look for Fidelity Summary and ADP Summary (owner 2026-11-30: "why we have so different
// balance headers? fix it"): the balance big on the left with its change lines under it as a table with no borders
// (values in one column, words in the next; owner 2026-11-24), the other facts in a compact table on the right (owner
// 2026-11-24: "move that part to top right"); they stay there while both fit, the words of the lines on the left wrap
// first (owner 2026-11-30: "I want to have last 4 lines in right top"); on a phone or a card too narrow for both the
// facts go under. Total gain/loss was the first fact on
// both; on Fidelity and on Combined Invested comes first (owner 2026-12-11), ADP keeps Total return first; and the head is at least as tall as the balance and four lines (7.5rem: 40 px + 4 x 20 px, or six facts of 20 px),
// so the chart starts at the same place on both cards (owner 2026-11-30: "total gain/loss must be on the same location",
// "consistent"); ADP has no Today line and no Pending; Fidelity's Cash (core) left with Invested on top, seven facts did not fit (owner 2026-12-11)
// `free`: a head with no chart under it (Fidelity Taxes) is as tall as its content, not held at the balance cards' height
export function BalanceHead({ value, lines, facts, id, free }: { value: string; lines: ReactNode; facts: ReactNode; id?: string; free?: boolean }) {
  return (
    // the balance side never gets narrower than its widest unbreakable part (min-content: the big number, a change with
    // its percent), the words of its lines wrap first; when even that and the facts do not fit on one line (a phone, a
    // narrow card of a three-column page: owner 2026-12-03, the big number ran under the facts) the facts go under it
    <div className={`flex ${free ? '' : 'min-h-30'} flex-wrap items-start justify-between gap-x-6 gap-y-2`} data-balance-head={id}>
      <div className="min-w-min flex-1 basis-52">
        <div className="num text-4xl font-semibold tracking-tight">{value}</div>
        <table className="text-sm"><tbody>{lines}</tbody></table>
      </div>
      <table className="flex-none text-xs" data-balance-facts><tbody className="[&_td]:py-0.5">{facts}</tbody></table>
    </div>
  );
}

/** one fact of a card: its name in grey, the value on the right (`strong`: the line that matters most) */
export function FactRow({ name, children, hint, strong }: { name: string; children: ReactNode; hint?: string; strong?: boolean }) {
  return (
    <tr><td className="pr-4 text-muted">{name}</td><td className={`num text-right ${strong ? 'font-semibold' : 'font-medium'}`} title={hint}>{children}</td></tr>
  );
}

/** one line under the balance: the change in dollars and percent, then its words (Today, 3M balance change, All-time gain);
 * the $ and the (%) in cells of their own, each right-aligned, so they line up from line to line (owner 2026-12-17) */
// `hint`: how its percent is worked out, a tooltip on the words
export function ChangeRow({ usd, pct, text, period, hint }: { usd: number | undefined; pct: number | null | undefined; text: string; period?: boolean; hint?: string }) {
  return (
    <tr data-period-change={period ? '' : undefined}>
      <GainLossParts as="td" usd={usd} pct={pct} classes={['align-top', 'pl-1 pr-3 align-top']} />
      <td className="text-muted" title={hint}>{text}</td>
    </tr>
  );
}

/**
 * The first facts of both balance cards, in the same rows (owner 2026-11-30): Total return (the all-time P&L: growth,
 * dividends and losses, the money put in set aside), then its two parts, Growth and Dividends; `--` until known
 */
// `afterTotal`: a row of the card's own right under Total return (Fidelity's Total G/L, owner 2026-12-08: "Below Total
// return"); `beforeGrowth`: Fidelity's Cost basis under Total G/L, then Growth in the gain or loss colour (owner 2026-12-10)
export function ReturnFacts({ facts, afterTotal, beforeGrowth }: { facts: ReturnType<typeof returnFacts>; afterTotal?: ReactNode; beforeGrowth?: ReactNode }) {
  return (
    <>
      <FactRow name={t('Total return')} hint={t('Everything earned or lost: the balance minus the money put in')}>{facts.total === null ? '--' : <GainLoss usd={facts.total} pct={facts.pct} />}</FactRow>
      {afterTotal}
      {beforeGrowth}
      <FactRow name={t('Growth')} hint={t('Total return without the dividends: what the prices added')}>{facts.growth === null ? '--' : <span className={`num ${tone(facts.growth)}`}>{signedUsd(facts.growth)}</span>}</FactRow>
      <FactRow name={t('Dividends')} hint={t('Dividends and interest paid in')}>{facts.dividends === null ? '--' : usd(facts.dividends)}</FactRow>
    </>
  );
}

/// <reference lib="esnext" />
import { rightCols } from '../app/head-align';
import { useRef, useState, type ReactNode } from 'react';
import type { AccountBetaRow, AccountsBeta, BetaBreakdown, BetaMix, BetaRow } from '../../shared/beta';
import type { TypedColumn } from '../../shared/typed-columns';
import { t } from '../app/i18n';
import { BetaCoverage, BetaValue, betaNumber, etf3yHint, sourceText } from './Beta';
import type { HeadColumn } from './TypedHead';
import { Zoom } from './Zoom';
import { ZoomTable } from './ZoomTable';
import { DASH, pct, siteDate, usd } from '../app/format';
import { TickerButton } from './TickerButton';

// Where an account's beta comes from (owner 2026-11-26: "check if we did good because I have a feeling that my beta
// numbers are not so low", then "yes, do all three"): every position of the account with its value, its share, its beta
// and source and what it adds to the account's beta, so the Contribution column sums to the number on the card. The
// rules are shared/beta.ts betaBreakdown, the same numbers mixBeta gives; this only draws them

const fixed = (n: number | null | undefined, digits: number): string => (typeof n === 'number' ? n.toFixed(digits) : DASH);
// the day the beta was read (an ISO time; cash has none)
const asOfDay = (r: BetaRow): string => (r.beta?.asOf ? siteDate(r.beta.asOf.slice(0, 10)) : DASH);

const COLS = (): (TypedColumn<BetaRow> & HeadColumn)[] => rightCols(['value', 'weight', 'beta', 'contribution'], [
  { key: 'symbol', label: t('Symbol'), text: (r) => r.symbol },
  { key: 'name', label: t('Name'), text: (r) => r.description },
  { key: 'value', label: t('Value'), text: (r) => usd(r.value), value: (r) => r.value },
  { key: 'weight', label: t('Weight'), hint: t('Its share of the account\'s value'), text: (r) => (r.weight === null ? DASH : pct(r.weight * 100)), value: (r) => (r.weight === null ? null : r.weight * 100) },
  { key: 'beta', label: t('Beta'), text: (r) => fixed(r.beta?.beta, 2), value: (r) => r.beta?.beta },
  { key: 'source', label: t('Source'), hint: t('Stocks: Fidelity\'s stock screener; the rest computed by us from Fidelity\'s prices against SPY; ETFs 3Y: Morningstar, only when the history is too short'), text: (r) => (r.beta ? sourceText(r.beta) : DASH) },
  { key: 'contribution', label: t('Contribution'), hint: t('What the position adds to the account\'s beta: its value × its beta ÷ the value with a beta; the column sums to the beta'), text: (r) => fixed(r.contribution, 3), value: (r) => r.contribution },
  { key: 'asOf', label: t('As of'), text: asOfDay },
]);
/** the table of the window: totals in words on top, then one row per position (those without a beta last) */
function BetaBreakdownTable({ breakdown }: { breakdown: BetaBreakdown }) {
  // a row keeps its key when its value changes, so the number counts to the new one instead of the row being rebuilt;
  // a symbol listed twice gets its place number so two rows never share a key
  const keys = new Map<BetaRow, string>();
  const seen = new Map<string, number>();
  breakdown.rows.forEach((r) => {
    const n = (seen.get(r.symbol) ?? 0) + 1;
    seen.set(r.symbol, n);
    keys.set(r, n === 1 ? r.symbol : `${r.symbol}#${n}`);
  });
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-sm text-muted" data-beta-totals>
        {t('Beta {beta}, covers {pct} of the value; positions without a beta: {n}', { beta: betaNumber(breakdown.beta), pct: pct(breakdown.coverage * 100), n: breakdown.missing })}
      </p>
      <ZoomTable cols={COLS()} rows={breakdown.rows} name="beta-breakdown" className="w-full whitespace-nowrap text-sm" row={(r) => (
        <tr key={keys.get(r) ?? r.symbol} data-row-key={keys.get(r) ?? r.symbol} className="border-t border-slate-100 dark:border-slate-800 [&>td]:px-2 [&>td]:py-1.5" data-beta-row={r.beta ? r.beta.source : 'none'}>
          <td className="font-semibold"><TickerButton symbol={r.symbol} /></td>
          <td className="max-w-[18rem] truncate text-xs text-muted" title={r.description}>{r.description}</td>
          <td className="num text-right">{usd(r.value)}</td>
          <td className="num text-right">{r.weight === null ? DASH : pct(r.weight * 100)}</td>
          <td className="num text-right">{fixed(r.beta?.beta, 2)}</td>
          <td>{r.beta?.source === 'etf3y'
            ? <span className="underline decoration-dotted underline-offset-2" title={etf3yHint()}>{sourceText(r.beta)}</span>
            : r.beta ? sourceText(r.beta) : DASH}</td>
          <td className="num text-right">{fixed(r.contribution, 3)}</td>
          <td className="num">{asOfDay(r)}</td>
        </tr>
      )} />
    </div>
  );
}

// What each account adds to the beta of several (the Grand total line of the Accounts card, owner 2026-12-08): the account,
// its value and share, its own beta and covered share, its contribution; the rules are shared/beta.ts accountsBeta
const ACCOUNT_COLS = (): (TypedColumn<AccountBetaRow> & HeadColumn)[] => rightCols(['value', 'weight', 'beta', 'coverage', 'contribution'], [
  { key: 'name', label: t('Account'), text: (r) => r.name },
  { key: 'value', label: t('Value'), text: (r) => usd(r.value), value: (r) => r.value },
  { key: 'weight', label: t('Weight'), hint: t('Its share of the value of the shown accounts'), text: (r) => (r.weight === null ? DASH : pct(r.weight * 100)), value: (r) => (r.weight === null ? null : r.weight * 100) },
  { key: 'beta', label: t('Beta'), text: (r) => fixed(r.beta, 2), value: (r) => r.beta },
  { key: 'coverage', label: t('Covered'), hint: t('The share of the account\'s value that has a beta'), text: (r) => pct(r.coverage * 100), value: (r) => r.coverage * 100 },
  { key: 'contribution', label: t('Contribution'), hint: t('What the account adds to the beta: its value × its beta ÷ the value of the accounts with a beta; the column sums to the beta'), text: (r) => fixed(r.contribution, 3), value: (r) => r.contribution },
]);
function AccountsBetaTable({ mix }: { mix: AccountsBeta }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="text-sm text-muted" data-beta-totals>
        {t('Beta {beta}, covers {pct} of the value; accounts without a beta: {n}', { beta: betaNumber(mix.beta), pct: pct(mix.coverage * 100), n: mix.missing })}
      </p>
      <ZoomTable cols={ACCOUNT_COLS()} rows={mix.rows} name="accounts-beta" className="w-full whitespace-nowrap text-sm" row={(r) => (
        <tr key={r.account} data-row-key={r.account} className="border-t border-slate-100 dark:border-slate-800 [&>td]:px-2 [&>td]:py-1.5" data-beta-row={r.beta === null ? 'none' : 'account'}>
          <td className="font-semibold max-sm:whitespace-normal" title={r.account}>{r.name}</td>
          <td className="num text-right">{usd(r.value)}</td>
          <td className="num text-right">{r.weight === null ? DASH : pct(r.weight * 100)}</td>
          <td className="num text-right">{fixed(r.beta, 2)}</td>
          <td className="num text-right">{pct(r.coverage * 100)}</td>
          <td className="num text-right">{fixed(r.contribution, 3)}</td>
        </tr>
      )} />
    </div>
  );
}

/**
 * A beta on the Accounts card: the number is a button that opens where it comes from in a ⤢ window grown out of it (the
 * focus comes back to it on close, Zoom), the covered share on the line under it
 */
function BetaButton({ name, mix, more, children }: { name: string; mix: BetaMix; more: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <div>
        <button ref={button} type="button" aria-haspopup="dialog" className="hit rounded transition-colors hover:text-brand" onClick={() => setOpen(true)} data-beta-button>
          <BetaValue mix={mix} more={more} />
        </button>
      </div>
      <BetaCoverage mix={mix} />
      <Zoom open={open} title={t('{account}, beta {beta}', { account: name, beta: betaNumber(mix.beta) })} origin={button} onClose={() => setOpen(false)}>
        {children}
      </Zoom>
    </>
  );
}

/** an account's beta, the positions behind it in the window */
export function AccountBeta({ name, breakdown }: { name: string; breakdown: BetaBreakdown }) {
  return <BetaButton name={name} mix={breakdown} more={t('Click for the positions behind it')}><BetaBreakdownTable breakdown={breakdown} /></BetaButton>;
}

/** the beta of several accounts, the accounts behind it in the window */
export function AccountsBetaCell({ name, mix }: { name: string; mix: AccountsBeta }) {
  return <BetaButton name={name} mix={mix} more={t('Click for the accounts behind it')}><AccountsBetaTable mix={mix} /></BetaButton>;
}

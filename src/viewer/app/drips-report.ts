/// <reference lib="esnext" />
// Fidelity Reports, DRIPs (owner 2026-12-01: "next DRIPs report"): the report of fidelity-reports (`dripsReport`,
// scio-examples' BuildFidelityAccountsDRIPsScioApp), from the positions the viewer has. Per account, each position with
// a distribution yield, a known frequency, a price and an ex-dividend date that does not reinvest yet: the Minimal DRIP
// (the value at which one payment buys 0.001 share) and the Amount Needed to reach it, in dollars and in shares; the
// most frequent payers first, then the smallest Minimal DRIP. Dates only when ahead of today
import type { Account, Position } from '../../shared/model';
import { capOf } from './dividends-report';

const FREQUENCY: Record<string, [string, number]> = {
  Annually: ['Annually', 1], Annual: ['Annually', 1], 'Semi-annually': ['Semi-annually', 2], 'Semi-Annual': ['Semi-annually', 2],
  Semiannually: ['Semi-annually', 2], 'Semi Annually': ['Semi-annually', 2], Quarterly: ['Quarterly', 4], Monthly: ['Monthly', 12], Weekly: ['Weekly', 52],
};

export interface DripLine {
  symbol: string; yieldPct: number; value: number; minimalDrip: number; needed: number;
  valueShares: number; minimalShares: number; neededShares: number;
  frequency: string; perYear: number; exDate: string; payDate: string; marketCapText: string;
}
export interface DripTable { account: Account; lines: DripLine[] }

const cents = (x: number): number => Math.round(x * 100) / 100;
const up3 = (x: number): number => Math.ceil(Math.round(x * 1e9) / 1e6) / 1000;
const near3 = (x: number): number => Math.round(x * 1000) / 1000;

/** the report of one account; `today`: ISO day, a date not ahead of it is left empty */
export function dripTable(account: Account, ps: readonly Position[], today: string): DripTable {
  const lines: DripLine[] = [];
  ps.forEach((p) => {
    if (p.account !== account.number || p.kind !== 'position') return;
    const symbol = (p.symbol ?? '').trim();
    const yieldPct = p.distRate ?? 0;
    const freq = FREQUENCY[(p.paymentFrequency ?? '').trim()];
    const price = p.lastPrice ?? 0;
    if (!symbol || symbol === 'SPAXX' || !(yieldPct > 0) || !freq || !(price > 0) || !p.exDate) return;
    const value = p.currentValue ?? 0;
    const minimal = (price * 0.001 * freq[1]) / (yieldPct / 100);
    const needed = Math.max(minimal - value, 0);
    if (!(minimal > 0 && needed > 0)) return;
    lines.push({
      symbol, yieldPct, value, minimalDrip: cents(minimal), needed: cents(needed),
      valueShares: near3(value / price), minimalShares: up3(minimal / price), neededShares: up3(needed / price),
      frequency: freq[0], perYear: freq[1], exDate: p.exDate > today ? p.exDate : '', payDate: p.payDate && p.payDate > today ? p.payDate : '', marketCapText: capOf(p.marketCapText),
    });
  });
  lines.sort((a, b) => b.perYear - a.perYear || a.minimalDrip - b.minimalDrip);
  return { account, lines };
}

/** every shown account in one CSV, an Account column first, then the columns of fidelity-reports */
export function dripsCsv(tables: readonly DripTable[]): string {
  const head = 'Account,Symbol,Yield %,Value $,Minimal DRIP $,Amount Needed $,Value Shares,Minimal DRIP Shares,Amount Needed Shares,Frequency,Payments/Year,Ex. Dividend Date,Payment Date,Market cap';
  const rows = tables.flatMap((t) => t.lines.map((l) => [t.account.name.replace(/,/g, ' '), l.symbol, l.yieldPct.toFixed(2), l.value.toFixed(2), l.minimalDrip.toFixed(2), l.needed.toFixed(2),
    l.valueShares.toFixed(3), l.minimalShares.toFixed(3), l.neededShares.toFixed(3), l.frequency, String(l.perYear).padStart(2, '0'), l.exDate, l.payDate, l.marketCapText].join(',')));
  return [head].concat(rows).join('\n') + '\n';
}

/// <reference lib="esnext" />
// X-ray of the allocation cards (owner, plan accounts-xray-mode): every fund replaced by what it holds, from the calculation of the Defunds
// page (app/look-through.ts). Nothing is estimated: what is not expanded stays a named line, the lines add up to the total
import type { Account, Dataset, Position } from '../../shared/model';
import { cell, slugOf, two, type Cut } from './categories';
import { isFundType, positionsIn, sectorName, sliceName, type Slice } from './derive';
import { isLeft, lookPositions, lookThrough, type CompanyVia, type LookResult } from './look-through';
import type { LookState } from './look-through-feed';
import { stocksSector } from './sector-names';
import { typeName } from './summary';

export const BONDS = 'Bonds';
export const REST = 'Rest of expanded funds';
export const NOT_EXPANDED = 'Funds not expanded';

/** one security, one fund that stays a fund, the rest of one expanded fund, or one cash line */
export interface XrayLine { key: string; tickers: string[]; name: string; sector: string; type: string; direct: number; through: number; total: number; via: CompanyVia[] }
export interface Xray {
  total: number; lines: XrayLine[]; funds: number; expanded: number;
  /** the money of the funds in no company, and whether there is any (Defunds: "at least") */
  left: number; atLeast: boolean;
  /** no fund could be read */ failed: boolean; /** funds are expanded, the Stocks file with the sectors is not read */ noSectors: boolean;
  /** the positions with a negative value: in no line and not in the total */ skipped: number;
}

export function xray(look: LookResult, ps: readonly Position[], sectorsRead: boolean): Xray {
  const first = new Map<string, Position>();
  let skipped = 0;
  ps.forEach((p) => {
    const value = p.currentValue ?? 0;
    if (p.kind !== 'pending' && value < 0) skipped += value;
    if (p.kind !== 'position' || !(value > 0)) return;
    const have = first.get(p.symbol);
    if (!have || (!have.sector && p.sector)) first.set(p.symbol, p);
  });
  const lines: XrayLine[] = [];
  const inner = new Map<string, XrayLine>();
  look.companies.forEach((c) => {
    const own = c.held.map((s) => first.get(s)).filter((p): p is Position => !!p);
    const fund = c.isFund && !own.length;
    const line: XrayLine = {
      key: c.key, tickers: c.tickers, name: c.name, direct: c.direct, through: c.through, total: c.total, via: c.via,
      sector: own.find((p) => !!p.sector)?.sector || (fund ? NOT_EXPANDED : c.sector || (c.debt && !own.length ? BONDS : 'Other')),
      type: own.length ? typeName(own[0]!.securityType) || 'Other' : fund ? NOT_EXPANDED : c.sector || c.share ? 'Equity' : c.debt ? BONDS : 'Other',
    };
    lines.push(line);
    if (fund) c.tickers.forEach((s) => inner.set(s, line));
  });
  look.funds.forEach((f) => {
    const p = first.get(f.symbol);
    if (f.status === 'ok') {
      if (Math.abs(f.rest) >= 0.005) lines.push({ key: `rest:${f.symbol}`, tickers: [f.symbol], name: p?.description ?? '', sector: REST, type: REST, direct: 0, through: f.rest, total: f.rest, via: [] });
      return;
    }
    const isFund = !p || isFundType(p);
    const same = isFund ? inner.get(f.symbol) : undefined;
    if (same) { same.direct += f.value; same.total += f.value; return; }
    lines.push({ key: `fund:${f.symbol}`, tickers: [f.symbol], name: p?.description ?? '', sector: isFund ? NOT_EXPANDED : sliceName(p!, sectorName), type: isFund ? NOT_EXPANDED : sliceName(p!, (x) => typeName(x.securityType)), direct: f.value, through: 0, total: f.value, via: [] });
  });
  lookPositions(ps).filter((p) => p.kind === 'cash').forEach((p) => lines.push({ key: `cash:${p.symbol}`, tickers: [p.symbol], name: p.name, sector: 'Cash', type: 'Cash', direct: p.value, through: 0, total: p.value, via: [] }));
  const expanded = look.funds.filter((f) => f.status === 'ok').length;
  return {
    total: look.total, lines, funds: look.funds.length, expanded, left: look.rest + look.notCovered, atLeast: isLeft(look),
    failed: look.funds.length > 0 && look.funds.every((f) => f.status === 'failed'), noSectors: expanded > 0 && !sectorsRead, skipped,
  };
}

// the last calculation, shared by every card and the Defunds page: a quarter of a second on 194 funds
let last: { ds: Dataset; key: string; state: LookState | null; look: LookResult } | null = null;
export function lookOf(ds: Dataset, accounts: readonly Account[], state: LookState | null): LookResult {
  const key = accounts.map((a) => a.number).join(',');
  if (last && last.ds === ds && last.key === key && last.state === state) return last.look;
  // the one place where the sector names of the Stocks app become Fidelity's
  const sectors = Object.fromEntries(Object.entries(state?.sectors ?? {}).map(([s, name]) => [s, stocksSector(name) || name]));
  const look = lookThrough({ positions: lookPositions(positionsIn(ds, accounts.slice())), funds: state?.funds ?? {}, sectors, fundTickers: new Set(state?.fundTickers ?? []) });
  last = { ds, key, state, look };
  return look;
}
const views = new WeakMap<LookResult, Xray>();
export function xrayOf(ds: Dataset, accounts: readonly Account[], state: LookState | null): Xray {
  const look = lookOf(ds, accounts, state);
  const view = views.get(look) ?? xray(look, positionsIn(ds, accounts.slice()), Object.keys(state?.sectors ?? {}).length > 0);
  views.set(look, view);
  return view;
}

export interface XrayRow { name: string; value: number; direct: number; through: number; pct: number }
const byValue = (a: { value: number; name: string }, b: { value: number; name: string }): number => b.value - a.value || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
/** the categories of a cut, largest first; the shares are of everything the shown accounts hold */
export function xrayRows(x: Xray, cut: Cut): XrayRow[] {
  const by = new Map<string, XrayRow>();
  x.lines.forEach((l) => {
    const r = by.get(l[cut]) ?? { name: l[cut], value: 0, direct: 0, through: 0, pct: 0 };
    r.value += l.total; r.direct += l.direct; r.through += l.through;
    by.set(l[cut], r);
  });
  return Array.from(by.values()).filter((r) => Math.abs(r.value) >= 0.005).map((r) => ({ ...r, pct: x.total ? (r.value / x.total) * 100 : 0 })).sort(byValue);
}
export const xraySlices = (x: Xray, cut: Cut): Slice[] => xrayRows(x, cut).map(({ name, value, pct }) => ({ name, value, pct }));

/** `label`: the tickers, else the name, never twice in one category; `pct`: of the category; `ofAll`: of the portfolio, the share of Defunds */
export interface XrayMember { key: string; label: string; tickers: string[]; name: string; value: number; direct: number; through: number; pct: number; ofAll: number; via: CompanyVia[] }
export function xrayMembers(x: Xray, cut: Cut, name: string): XrayMember[] {
  const lines = x.lines.filter((l) => l[cut] === name);
  const sum = lines.reduce((s, l) => s + l.total, 0);
  const seen = new Map<string, number>();
  return lines.map((l) => ({ key: l.key, label: l.tickers.join(', ') || l.name, tickers: l.tickers, name: l.name, value: l.total, direct: l.direct, through: l.through, pct: sum > 0 ? (l.total / sum) * 100 : 0, ofAll: x.total ? (l.total / x.total) * 100 : 0, via: l.via }))
    .sort(byValue)
    .map((m) => { const n = (seen.get(m.label) ?? 0) + 1; seen.set(m.label, n); return n > 1 ? { ...m, label: `${m.label} (${n})` } : m; });
}

const csv = (lines: Array<Array<string | number>>): string => lines.map((l) => l.map(cell).join(',')).join('\n') + '\n';
export const xrayCsv = (rows: readonly XrayRow[]): string => csv([['Name', 'Value', 'Direct', 'Through funds', 'Allocation %'], ...rows.map((r) => [r.name, two(r.value), two(r.direct), two(r.through), two(r.pct)])]);
export const xrayMembersCsv = (rows: readonly XrayMember[]): string => csv([['Symbol', 'Name', 'Value', 'Direct', 'Through funds', 'Allocation %', 'Share of portfolio %', 'Funds'], ...rows.map((r) => [r.tickers.join(' '), r.name, two(r.value), two(r.direct), two(r.through), two(r.pct), two(r.ofAll), r.via.map((v) => v.fund).join(' ')])]);
export const xrayFile = (cut: Cut, today: string, name?: string): string => `accounts-categories-xray-${cut}${name === undefined ? '' : `-${slugOf(name)}`}-${today}.csv`;

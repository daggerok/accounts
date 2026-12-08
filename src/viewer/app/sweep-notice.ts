/// <reference lib="esnext" />
// The take profit notice (owner 2026-12-07, plan swing-low-screener): a held position whose last week or month closed
// back below a swept high (PWH, PMH) or a month back below its all-time high (ATH) is told once, for that symbol, chip
// and candle. Off by default: the popup only with its switch in ⚙️ Settings (prefs.sweepNotices); the notifications map
// records it whatever the switch says, like every notice of the viewer (app/notice-logs.ts). The keys told are kept in
// this browser under the app's prefix, dropped once their candle is more than 400 days old
import { noticeOf, pushNotice } from '../../shared/notice';
import { sweepSell, type SweepItem } from '../../shared/notice-words';
import type { SweepChip } from '../../shared/price-candles';
import { notices } from './data';
import { noteOwn } from './notice-logs';
import type { SweepLine } from './sweeps-view';

/** the chips the notice tells: the confirmed sells of a week, a month and the all-time high */
export const NOTICE_CHIPS: readonly SweepChip[] = ['PWH', 'PMH', 'ATH'];
export const SWEEP_SEEN_KEY = 'accounts.sweep-notices-seen';
const KEEP_DAYS = 400;

const keyOf = (symbol: string, chip: string, start: string): string => `${symbol}|${chip}|${start}`;
const startOf = (key: string): string => key.split('|')[2] ?? '';
const daysBefore = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};

/**
 * What is new in the Take profit list against the keys told before: per symbol its chips not told yet (PWH, PMH, ATH
 * only), and the keys to keep: the old ones whose candle started within 400 days of `today`, and the new ones
 */
export function newSells(sell: readonly SweepLine[], seen: readonly string[], today: string): { items: SweepItem[]; seen: string[] } {
  const told = new Set(seen);
  const items: SweepItem[] = [];
  const added: string[] = [];
  sell.forEach((l) => {
    const fresh = l.list.filter((s) => NOTICE_CHIPS.indexOf(s.chip) >= 0 && !told.has(keyOf(l.symbol, s.chip, s.start)));
    if (!fresh.length) return;
    items.push({ symbol: l.symbol, chips: fresh.map((s) => s.chip).join(' ') });
    fresh.forEach((s) => added.push(keyOf(l.symbol, s.chip, s.start)));
  });
  const from = daysBefore(today, KEEP_DAYS);
  return { items, seen: seen.filter((k) => startOf(k) >= from).concat(added) };
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;
const browserStorage = (): Storage => { try { return globalThis.localStorage ?? MEMORY; } catch { return MEMORY; } };
const kept = new Map<string, string>();
// no localStorage (a test run, a blocked one): this visit only
const MEMORY: Storage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); } };
export function readSeen(storage: Storage): string[] {
  try {
    const v = JSON.parse(storage.getItem(SWEEP_SEEN_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

/** tells what is new: always into the notifications map, as a popup only while `popup` (the switch) is on */
export function announceSweeps(sell: readonly SweepLine[], today: string, popup: boolean, storage: Storage = browserStorage(), now: number = Date.now()): void {
  const before = readSeen(storage);
  const { items, seen } = newSells(sell, before, today);
  if (!items.length && seen.length === before.length) return;
  try { storage.setItem(SWEEP_SEEN_KEY, JSON.stringify(seen)); } catch { /* a private window: told again next time */ }
  if (!items.length) return;
  const n = noticeOf('ok', sweepSell(items), now, 'fidelity');
  noteOwn(n);
  if (popup) notices.set(pushNotice(notices.get(), n));
}

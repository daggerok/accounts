/// <reference lib="esnext" />
// What glowed is also said (owner 2026-12-02: "I saw dividends highlighted but I haven't seen any notification ... make
// sure that we will see all the notifications if we do highlights, with that it will be clear what has happened"): the
// cards and tables that start to glow within a moment are gathered per site and told in one notice, like the script's
// own ones, while 🔔 is on; the notifications map records it whatever 🔔 says (app/notice-logs.ts)
import type { Word } from '../../shared/notice-words';
import { noticeOf, pushNotice, type NoticeSite } from '../../shared/notice';
import { notices, notifyOn } from './data';
import { noteOwn } from './notice-logs';

/** the most cards a notice lists; the rest is one "and N more" line (a toast never grows past the screen) */
export const MAX_CARDS = 8;

/**
 * a heading, then one line a card (owner 2026-12-09, about one comma line "Fidelity, Your top and bottom movers, ...
 * updated on this page": "where is our list items?"; one item a line, owner 2026-11-25). The site's own name is not a
 * card (the notice's top line already says it), unless it is all that glowed. Past MAX_CARDS: "and N more"
 */
export const updateWords = (names: readonly string[], site?: NoticeSite): Word[] => {
  const own = site === 'adp' ? 'ADP 401k' : 'Fidelity';
  const cards = names.filter((n) => n.toLowerCase() !== own.toLowerCase());
  const shown = cards.length ? cards : names;
  const list: Word[] = shown.slice(0, MAX_CARDS).map((name) => ({ key: '{card}', params: { card: name } }));
  if (shown.length > MAX_CARDS) list.push({ key: 'and {n} more', params: { n: shown.length - MAX_CARDS } });
  return [{ key: 'Updated on this page:' }, ...list];
};

/** how long the glows of one data arrival are gathered before the notice */
const GATHER_MS = 900;
const pending = new Map<NoticeSite, string[]>();
let timer: ReturnType<typeof setTimeout> | null = null;

function flush(): void {
  timer = null;
  const now = Date.now();
  pending.forEach((names, site) => {
    if (!names.length) return;
    const n = noticeOf('ok', updateWords(names, site), now, site);
    noteOwn(n);
    if (notifyOn.get()) notices.set(pushNotice(notices.get(), n));
  });
  pending.clear();
}

/** a card or table of this site started to glow */
export function notePulse(name: string, site: NoticeSite): void {
  const list = pending.get(site) ?? [];
  if (list.indexOf(name) < 0) list.push(name);
  pending.set(site, list);
  if (!timer) timer = setTimeout(flush, GATHER_MS);
}

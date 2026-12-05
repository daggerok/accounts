/// <reference lib="esnext" />
// What glowed is also said (owner 2026-12-02: "I saw dividends highlighted but I haven't seen any notification ... make
// sure that we will see all the notifications if we do highlights, with that it will be clear what has happened"): the
// cards and tables that start to glow within a moment are gathered per site and told in one notice, like the script's
// own ones, while 🔔 is on; the notifications map records it whatever 🔔 says (app/notice-logs.ts)
import { NOTICE_LINES, type Word } from '../../shared/notice-words';
import { noticeOf, pushNotice, type NoticeSite } from '../../shared/notice';
import { notices, notifyOn } from './data';
import { noteOwn } from './notice-logs';

/** the notice lines: what happened, then the cards one a line, the rest counted */
export function updateWords(names: readonly string[]): Word[] {
  const room = NOTICE_LINES - 1;
  const shown = names.length > room ? names.slice(0, room - 1) : names.slice();
  const words: Word[] = [{ key: 'Updated on this page' }].concat(shown.map((card) => ({ key: '{card}', params: { card } })));
  return names.length > shown.length ? words.concat({ key: 'and {n} more', params: { n: names.length - shown.length } }) : words;
}

/** how long the glows of one data arrival are gathered before the notice */
export const GATHER_MS = 900;
const pending = new Map<NoticeSite, string[]>();
let timer: ReturnType<typeof setTimeout> | null = null;

function flush(): void {
  timer = null;
  const now = Date.now();
  pending.forEach((names, site) => {
    if (!names.length) return;
    const n = noticeOf('ok', updateWords(names), now, site);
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

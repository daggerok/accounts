/// <reference lib="esnext" />
// The Guide (owner 2026-12-04: "similarly to Stocks or investments we must add a guide for fundamentals ... and we will be
// doing the same everywhere"; pattern in-app-guide, the React version of fundamentals): how the app works, then the
// reference of every table column with what it shows, both found by one search field. The full screen window of
// ui/Zoom.tsx, the same as a chart's ⤢ and the Fundamentals window (owner 2026-12-09: "like for the full screen", "like for
// our charts and fundamentals"): ✕, a press on the dim page and Esc close it, Tab stays inside, the focus goes back to what
// opened it. The topics and the reference flow in as many columns as the width holds, an entry never split. The reference
// is read from the same column definitions the tables draw (Positions COLUMNS, Activity and ADP Activity COLS), so it never
// tells another story than the tables. The search finds by the English and the Russian words in either language (owner
// 2026-12-09); a jump from a column (ui/ColumnHelp.tsx) types its name and scrolls to its entry, marked for a moment
import { useEffect, useRef, useState } from 'react';
import { entryKey, markTarget, matches, queryWords, setGuideQuery, guideState, type GuidePage } from '../app/guide';
import { lang, loadRu, t, withLang, type Lang } from '../app/i18n';
import { pageName } from '../app/pages';
import { COLS as activityCols } from './Activity';
import { COLS as adpCols } from './AdpHistoryTable';
import { guideTopics } from './guide-words';
import { COLUMNS as positionCols } from './position-cols';
import { useStore } from './useStore';
import { Zoom } from './Zoom';
import { memoWords, useMemoWords } from './memoWords';

const MUTED = 'text-muted';
// as many columns as fit, each at least ~26rem; an entry or a topic stays whole in one column
const FLOW = 'columns-1 gap-x-10 md:columns-[26rem]';
const MARK_MS = 2400;

type Column = { key: string; label: string; hint?: string; full?: string };
type Entry = { key: string; name: string; about?: string };
type Group = { id: string; title: string; entries: Entry[] };

/** a column as the reference shows it: its full name, and its hint when that says more than the name */
const entry = (page: GuidePage, c: Column): Entry => {
  const name = c.full ?? c.label;
  return { key: entryKey(page, c.key), name, about: c.hint && c.hint !== name ? c.hint : undefined };
};

/**
 * the reference: the Positions columns by the groups of the columns window, then the two tables of Activity (the Fidelity
 * one, then the 401k one), named by the pages of the scope tree
 */
function groups(): Group[] {
  const positions = pageName('positions');
  const byGroup: Group[] = [];
  positionCols().forEach((c) => {
    let g = byGroup.find((x) => x.title === `${positions}: ${c.group}`);
    if (!g) { g = { id: `positions-${byGroup.length + 1}`, title: `${positions}: ${c.group}`, entries: [] }; byGroup.push(g); }
    g.entries.push(entry('positions', c));
  });
  return [
    ...byGroup,
    { id: 'activity', title: `${pageName('activity')}: ${t('Fidelity')}`, entries: activityCols([]).map((c) => entry('activity', c)) },
    { id: 'adpActivity', title: `${t('Activity')}: ${t('ADP 401k')}`, entries: adpCols([]).map((c) => entry('adpActivity', c)) },
  ];
}

/** every text of an entry the search looks in: its own, and the same entry in the other language */
const entryTexts = (g: Group, e: Entry): string[] => [e.key, e.name, e.about ?? '', g.title];

/** the reference and the topics in the page's language, each with its words in both languages for the search */
function index(shown: Lang) {
  const other: Lang = shown === 'ru' ? 'en' : 'ru';
  const here = groups();
  const there = withLang(other, groups);
  const topics = guideTopics();
  const topicsThere = withLang(other, guideTopics);
  return {
    topics: topics.map((g) => {
      const o = topicsThere.find((x) => x.id === g.id);
      return { ...g, words: [g.title, ...g.body, ...(o ? [o.title, ...o.body] : [])] };
    }),
    groups: here.map((g, gi) => ({
      ...g,
      entries: g.entries.map((e, ei) => {
        const og = there[gi];
        const oe = og?.entries[ei];
        return { ...e, words: entryTexts(g, e).concat(og && oe ? entryTexts(og, oe) : []) };
      }),
    })),
  };
}

// memoised: App draws again on every status message of the script, the Guide only when it opens, closes or the language changes
export const Guide = memoWords(function Guide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const language = useStore(lang);
  const { query, target, jump } = useStore(guideState);
  // the Russian words are a chunk of their own (review PERF1): the Guide loads them once it opens, for the search
  const [ruReady, setRuReady] = useState(false);
  useEffect(() => { if (open && !ruReady) loadRu().then(() => setRuReady(true), () => undefined); }, [open, ruReady]);
  const all = useMemoWords(() => index(language), [language, ruReady]);
  const words = queryWords(query);
  const topics = all.topics.filter((g) => matches(words, g.words));
  const found = all.groups.map((g) => ({ ...g, entries: g.entries.filter((e) => matches(words, e.words)) })).filter((g) => g.entries.length);
  const shownKeys = found.flatMap((g) => g.entries.map((e) => e.key));
  // a jump: scroll its entry into view and mark it for a moment (no smooth scroll when the system asks for less motion).
  // The target is used once: a search typed later and cleared again does not jump back to it
  const [marked, setMarked] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const unmark = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toMark = open ? markTarget(shownKeys, target) : null;
  useEffect(() => {
    if (!toMark) return undefined;
    let frame = 0;
    let tries = 0;
    // the window draws its body a moment after it opens: look again on the next frames until the entry is there
    const go = () => {
      const el = body.current?.querySelector<HTMLElement>(`[data-guide-column="${toMark}"]`);
      if (!el && ++tries < 20) { frame = requestAnimationFrame(go); return; }
      const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el?.scrollIntoView?.({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
      setMarked(toMark);
      clearTimeout(unmark.current);
      unmark.current = setTimeout(() => setMarked(null), MARK_MS);
      guideState.set((st) => (st.target === toMark ? { ...st, target: '' } : st));
    };
    frame = requestAnimationFrame(go);
    return () => cancelAnimationFrame(frame);
  }, [toMark, jump]);
  useEffect(() => () => clearTimeout(unmark.current), []);
  const search = (
    <input type="search" value={query} onChange={(e) => setGuideQuery(e.target.value)} placeholder={t('Search topics and columns…')} aria-label={t('Search topics and columns')}
      autoComplete="off" spellCheck={false} data-guide-search
      className="tap-text h-8 w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 text-sm focus:border-brand-strong focus:outline-none sm:w-72 dark:border-slate-600 dark:bg-slate-900" />
  );
  return (
    <Zoom open={open} title={t('Guide')} onClose={onClose} tools={search} focusOn="[data-guide-search]">
      <div ref={body} className="flex flex-col gap-8 text-sm leading-6" data-guide>
        {topics.length > 0 && (
          <section className="flex flex-col gap-4" aria-labelledby="guide-how">
            <h3 id="guide-how" className="text-base font-semibold">{t('How it works')}</h3>
            <div className={FLOW}>
              {topics.map((g) => (
                <article key={g.id} className="mb-5 flex break-inside-avoid flex-col gap-1.5" data-guide-topic={g.id}>
                  <h4 className="font-semibold">{g.title}</h4>
                  {g.body.map((p, i) => <p key={i} className="text-slate-700 dark:text-slate-300">{p}</p>)}
                </article>
              ))}
            </div>
          </section>
        )}
        {found.length > 0 && (
          <section className="flex flex-col gap-4" aria-labelledby="guide-columns">
            <div className="flex flex-col gap-1">
              <h3 id="guide-columns" className="text-base font-semibold">{t('Column reference')}</h3>
              <p className={`text-xs ${MUTED}`}>{t('The columns of the tables by page, named as in their headers; under each its full name or what it shows')}</p>
            </div>
            <div className={FLOW}>
              {found.map((g) => (
                <div key={g.id} className="mb-5" data-guide-group={g.id}>
                  <h4 className="break-after-avoid px-2 pb-1 font-semibold">{g.title} <span className={`text-xs font-normal ${MUTED}`}>{g.entries.length}</span></h4>
                  <dl>
                    {g.entries.map((e) => (
                      <div key={e.key} className={`flex break-inside-avoid flex-col gap-0.5 rounded-md border-t border-slate-200 px-2 py-2 transition-colors duration-700 motion-reduce:transition-none dark:border-slate-700 ${marked === e.key ? 'bg-brand-soft' : ''}`}
                        data-guide-column={e.key} data-guide-marked={marked === e.key ? '' : undefined}>
                        <dt className="font-medium">{e.name}</dt>
                        {e.about && <dd className="text-slate-700 dark:text-slate-300">{e.about}</dd>}
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </section>
        )}
        {!topics.length && !found.length && <p className={MUTED} data-guide-empty>{t('Nothing found')}</p>}
      </div>
    </Zoom>
  );
});

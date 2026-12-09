/// <reference lib="esnext" />
// The Guide (owner 2026-12-04: "similarly to Stocks or investments we must add a guide for fundamentals ... and we will be
// doing the same everywhere"; pattern in-app-guide, the React version of fundamentals): how the app works, then the
// reference of every table column with its full name or what it shows, both found by one search field. A modal window of
// ui/Zoom.tsx in its text size (✕, a press on the dim page and Esc close it, Tab stays inside, the focus goes back to the
// 📖 that opened it). The reference is read from the same column definitions the tables draw (Positions COLUMNS,
// Activity and ADP Activity COLS), so it never tells another story than the tables
import { memo, useState } from 'react';
import { matches, queryWords } from '../app/guide';
import { lang, t } from '../app/i18n';
import { pageName } from '../app/pages';
import { COLS as activityCols } from './Activity';
import { COLS as adpCols } from './AdpHistoryTable';
import { guideTopics } from './guide-words';
import { COLUMNS as positionCols } from './position-cols';
import { useStore } from './useStore';
import { Zoom } from './Zoom';

const MUTED = 'text-slate-500 dark:text-slate-400';

type Column = { key: string; label: string; hint?: string; full?: string };
type Entry = { key: string; name: string; about?: string };
type Group = { id: string; title: string; entries: Entry[] };

/** a column as the reference shows it: its full name, and its hint when that says more than the name */
const entry = (page: string, c: Column): Entry => {
  const name = c.full ?? c.label;
  return { key: `${page}:${c.key}`, name, about: c.hint && c.hint !== name ? c.hint : undefined };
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
    { id: 'adpActivity', title: `${pageName('activity')}: ${t('ADP 401k')}`, entries: adpCols([]).map((c) => entry('adpActivity', c)) },
  ];
}

// memoised: App draws again on every status message of the script, the Guide only when it opens, closes or the language changes
export const Guide = memo(function Guide({ open, onClose }: { open: boolean; onClose: () => void }) {
  useStore(lang);
  const [query, setQuery] = useState('');
  const words = queryWords(query);
  const topics = guideTopics().filter((g) => matches(words, [g.title, ...g.body]));
  const found = groups().map((g) => ({ ...g, entries: g.entries.filter((e) => matches(words, [e.key, e.name, e.about, g.title])) })).filter((g) => g.entries.length);
  const search = (
    <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search topics and columns…')} aria-label={t('Search topics and columns')}
      autoComplete="off" spellCheck={false} data-guide-search
      className="tap-text h-8 w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 text-sm focus:border-[var(--brand-strong)] focus:outline-none sm:w-72 dark:border-slate-600 dark:bg-slate-900" />
  );
  return (
    <Zoom open={open} title={t('Guide')} onClose={onClose} tools={search} size="text">
      <div className="flex flex-col gap-6 text-sm leading-6" data-guide>
        {topics.length > 0 && (
          <section className="flex flex-col gap-4" aria-labelledby="guide-how">
            <h3 id="guide-how" className="text-base font-semibold">{t('How it works')}</h3>
            {topics.map((g) => (
              <article key={g.id} className="flex flex-col gap-1.5" data-guide-topic={g.id}>
                <h4 className="font-semibold">{g.title}</h4>
                {g.body.map((p, i) => <p key={i} className="text-slate-700 dark:text-slate-300">{p}</p>)}
              </article>
            ))}
          </section>
        )}
        {found.length > 0 && (
          <section className="flex flex-col gap-4" aria-labelledby="guide-columns">
            <div className="flex flex-col gap-1">
              <h3 id="guide-columns" className="text-base font-semibold">{t('Column reference')}</h3>
              <p className={`text-xs ${MUTED}`}>{t('The columns of the tables by page, named as in their headers; under each its full name or what it shows')}</p>
            </div>
            {found.map((g) => (
              <div key={g.id} className="flex flex-col gap-2" data-guide-group={g.id}>
                <h4 className="font-semibold">{g.title} <span className={`text-xs font-normal ${MUTED}`}>{g.entries.length}</span></h4>
                <dl className="flex flex-col divide-y divide-slate-200 dark:divide-slate-700">
                  {g.entries.map((e) => (
                    <div key={e.key} className="flex flex-col gap-0.5 py-2" data-guide-column={e.key}>
                      <dt className="font-medium">{e.name}</dt>
                      {e.about && <dd className="text-slate-700 dark:text-slate-300">{e.about}</dd>}
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </section>
        )}
        {!topics.length && !found.length && <p className={MUTED} data-guide-empty>{t('Nothing found')}</p>}
      </div>
    </Zoom>
  );
});

/// <reference lib="esnext" />
import { useMemo, useState } from 'react';
import { NOTICE_GROUPS, detailWords, titleWords, type NoticeGroup } from '../../shared/notice-log';
import { lang, t } from '../app/i18n';
import { filterRows, mapCounts, mapRows, mergeLogs, type MapRow } from '../app/notice-catalog';
import { NOTICE_FILTERS, type NoticeFilter } from '../app/notice-filter';
import { clearNoticeLogs, ownNoticeLog, scriptNoticeLog } from '../app/notice-logs';
import { closeNotices } from '../app/notices-page';
import { setPrefs } from '../app/prefs';
import { Card } from './Card';
import { readTime } from '../app/format';
import { CORNER_BUTTON, CloseIcon } from './icons';
import { NoticeDot, NoticeSiteLabel, useNoticeLines } from './NoticeParts';
import { Pills } from './Pills';
import { usePref, useStore } from './useStore';

// The notifications map at #notices (owner 2026-12-05: "collect all out possible different kinds of notifications and
// create a little audit page for them as a map, so each time new notification will arrive it will override previous and
// we will see only last notificaations", "thnk where and how we can check them"): every kind there is (app/notice-catalog.ts)
// in its site's card, each with the last notice of that kind and its time, or "not seen yet" with a sample. The script
// records every notice whatever 🔔 says (shared/notice-log.ts), so the map is the place to check what happened while the
// popups were off or nobody looked. Opened from ⚙️ Settings next to the 🔔 switch, or by the address
const GROUP_NAME: Record<NoticeGroup, () => string> = { fidelity: () => 'Fidelity', adp: () => t('ADP 401k'), app: () => t('App') };
const FILTER_NAME: Record<NoticeFilter, () => string> = { all: () => t('All'), error: () => t('Errors'), warning: () => t('Warnings'), seen: () => t('Seen') };

function Row({ row }: { row: MapRow }) {
  const language = useStore(lang);
  const say = useNoticeLines();
  const n = row.last ?? row.sample;
  // the kind's own lines with the values of one notice as … (the values are in the lines under it)
  const words = titleWords(n);
  const title = words ? say(words).join(' · ') : n.text.split('\n')[0]!;
  // a notice of plain text (the viewer's own of before, a script older than the words): the lines of its text
  const details = words ? say(detailWords(n)) : n.text.split('\n').slice(1);
  return (
    <li className="flex items-start gap-3" data-notice-kind={row.kind} data-level={row.level} data-seen={row.last ? 'yes' : 'no'}>
      <NoticeDot level={row.level} />
      <div className="flex min-w-0 flex-1 flex-col break-words">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className={`min-w-0 font-semibold ${row.last ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}>{title}</span>
          <span className="num whitespace-nowrap text-xs text-muted" data-notice-when>{row.last ? readTime(row.last.at, language) : t('not seen yet')}</span>
        </div>
        {/* the viewer's own notices about a site's page say which one, like the popups */}
        {row.group === 'app' && n.site && <NoticeSiteLabel site={n.site} level={n.level} />}
        {details.map((line, i) => <span key={i} className={row.last ? 'text-slate-600 dark:text-slate-300' : 'text-slate-400 dark:text-slate-500'}>{line}</span>)}
      </div>
    </li>
  );
}

export function NoticesMap() {
  useStore(lang);
  const filter = usePref('noticesFilter');
  const script = useStore(scriptNoticeLog);
  const own = useStore(ownNoticeLog);
  const rows = useMemo(() => mapRows(mergeLogs(script, own)), [script, own]);
  const counts = mapCounts(rows);
  const shown = filterRows(rows, filter);
  // Clear map asks first, inside the app (no window.confirm): the question and its two answers in place of the button
  const [asking, setAsking] = useState(false);
  return (
    <div className="flex flex-col" data-notices-map>
      <Card id="notices-map" titleHint={t('Every kind of notification the script and the app can show, with the last one of each. Use it to check what happened while popups were off')} title={t('Notifications map')}
        tools={<button type="button" className={CORNER_BUTTON} title={t('Close')} aria-label={t('Close')} onClick={closeNotices} data-notices-close><CloseIcon /></button>}>
        <p className="text-xs text-slate-600 dark:text-slate-300">{t('Every kind of notification the script and the app can show, with the last one of each kind: a new one replaces the one before. They are kept even while 🔔 popups are off')}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm" data-notices-counts>
          <span>{t('Seen: {seen} of {all}', { seen: counts.seen, all: counts.all })}</span>
          <span className="flex items-center gap-1.5"><NoticeDot level="error" /><span>{t('Errors: {n}', { n: counts.errors })}</span></span>
          <span className="flex items-center gap-1.5"><NoticeDot level="warning" /><span>{t('Warnings: {n}', { n: counts.warnings })}</span></span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Pills items={NOTICE_FILTERS} value={filter} label={t('Show')} labelOf={(f) => FILTER_NAME[f]()} onChange={(f) => setPrefs({ noticesFilter: f })} />
          {asking
            ? <span className="ml-auto flex flex-wrap items-center justify-end gap-2 text-xs" role="group" aria-label={t('Clear map')} data-clear-ask>
                <span>{t('Clear the map? The last notices are forgotten')}</span>
                <button type="button" className="btn sm danger" onClick={() => { clearNoticeLogs(); setAsking(false); }} data-clear-yes>{t('Clear')}</button>
                <button type="button" className="btn sm" onClick={() => setAsking(false)} data-clear-no>{t('Cancel')}</button>
              </span>
            : <button type="button" className="btn sm danger ml-auto" disabled={!counts.seen} onClick={() => setAsking(true)} data-clear-map>{t('Clear map')}</button>}
        </div>
        {!shown.length && <p className="text-xs text-muted">{t('Nothing of this kind has been seen yet')}</p>}
      </Card>
      {/* one card a site; a site with nothing under the filter has no card */}
      <div className="gap-4 md:columns-2 lg:gap-6">
        {NOTICE_GROUPS.map((g) => {
          const mine = shown.filter((r) => r.group === g);
          if (!mine.length) return null;
          const all = rows.filter((r) => r.group === g);
          return (
            <Card key={g} titleHint={t('The notifications of this site, the last one of each kind with its time, or a sample when none was seen yet')} id={`notices-${g}`} title={GROUP_NAME[g]()}
              lead={<span className="num text-xs text-muted">{t('Seen: {seen} of {all}', { seen: all.filter((r) => r.last).length, all: all.length })}</span>}>
              <ul className="flex flex-col gap-3 text-sm">{mine.map((r) => <Row key={r.kind} row={r} />)}</ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

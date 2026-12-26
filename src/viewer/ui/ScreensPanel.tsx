/// <reference lib="esnext" />
import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { canJoin } from '../../shared/filter-combine';
import { finePointer } from '../app/focus';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { isQualityScreen, presetHint, ruleHint } from '../app/quality-presets';
import { firstHit, matchesQuery, pickerStep, plainHint, searchItem } from '../app/screen-search';
import { allScreens, canClearPick, cleanName, defOf, newOwnId, pickState, sameDef, screenGroups, screenLabel, sharedPatch, withDraft, type Screen, type ScreenDef, type ScreenOp } from '../app/screens';
import { CombinatorSwitch } from './CombinatorSwitch';
import { FilterField } from './FilterField';
import { SCREENS_PANEL } from './IconButtons';
import { MatchCounter } from './MatchCounter';
import { PickedLine } from './PickedLine';
import { QualityGuide } from './QualityGuide';
import { RatingThresholds } from './RatingThresholds';
import { clearScreen, runScreens, shownScreens } from './runScreens';
import { ScreenEditor } from './ScreenEditor';
import { ScreenImport } from './ScreenImport';
import { ScreenRow } from './ScreenRow';
import { ScreensReset } from './ScreensReset';
import { SlidePanel } from './SlidePanel';
import { usePrefs } from './useStore';

// 🔍 Screens (owner 2026-12-14: "here we will be placing our preconfigured filters and screeners ... start and then add
// with small steps"): a panel that slides down under the tabs panel from 🔍 and back up on 🔍, ✕, Esc or a press on the
// page. One searchable list of filters (owner 2026-12-26: "some kind of input where we can write keywords of these filters and
// click on them to enable ... without closing the dropdown list, also we should be able to deselect by clicking again"): the
// field, the count and the selected ones stay above it, a click on a row turns it on or off in place, the list stays open.
// Each row opens its editable details (ui/ScreenRow.tsx, ui/ScreenEditor.tsx). Edits are kept in the browser as drafts
// (`screenDrafts`) until Save, Save as or Reset; an edit of a selected screen shows on Positions at once
const HINTS: Record<string, string> = {
  drips: 'DRIPs: shares with a dividend and DRIP $ above 0, without K-1 partnerships, smallest DRIP $ first',
  trap: 'Dividends Trap: Dist. rate above 8 and Total % below -10, or a fundamental trap (dividend not growing, payout above 100%, weak interest coverage, rising net debt: 2 of 4): candidates to sell',
  'no-trap': 'No Dividends Trap: a dividend, no Dividends Trap, no fundamental trap and no K-1 partnership, the highest rate first. Funds are not a fundamental trap and stay',
  k1: 'K-1 in portfolio: held partnerships that send a Schedule K-1, the largest first: candidates to sell',
  quality: 'Quality Dividend Compounders: a dividend grown 10 years in a row, 5-year growth of 5% and more, payout up to 75%, free cash flow positive 5 years, no trap, no K-1',
  steady: 'Steady Base & FCF Growth: a steady monthly base (lows hold, range within 15%) and free cash flow growing 5% a year, no K-1',
  'h-yield': 'Dividend yield vs SPY (Hamlin): the yield is at least 2 times the SPY yield and at most 5%, a REIT may go above',
  'h-growth': 'Dividend growth 5Y (Hamlin): the dividend grew at least 3% a year over 5 years',
  'h-chowder': 'Chowder number (Hamlin): the dividend yield plus the 5-year dividend growth is at least 10',
  'h-fcf': 'FCF covers dividend (Hamlin): free cash flow is at least 1.5 times the dividends',
  'h-debt': 'Low debt (Hamlin): net debt to EBITDA below 2 or net debt to capital below 50%',
  'h-roe': 'ROE average (Hamlin): the average return on equity of 5 years is at least 12%',
  'h-cap': 'Market cap at least (Hamlin): the company is worth at least $5B',
  'b-yield': 'Meaningful yield (Bahnsen): Dist. rate of at least 2.5%',
  'b-streak': 'Dividend streak (Bahnsen): the dividend grew 5 years in a row',
  'b-growth': 'Dividend growth rate (Bahnsen): the dividend grew at least 4% a year over 5 years',
  'b-payout': 'Safe payout (Bahnsen): dividends take at most 75% of net income',
  'b-leverage': 'Conservative leverage (Bahnsen): net debt to EBITDA of at most 3',
  'b-coverage': 'Interest coverage (Bahnsen): EBIT covers the interest at least 5 times',
  'b-roic': 'High ROIC (Bahnsen): the operating income after tax is at least 10% of debt plus equity less cash',
  'b-pe': 'Forward P/E (Bahnsen): the price over the earnings expected next year is at most 18; a row without a positive forward P/E is no data',
  'b-buyback': 'True net buyback (Bahnsen): the diluted share count did not grow over the last 1 and 5 fiscal years, buybacks net of new shares and stock pay; a stock without the counts is no data',
  'b-shyield': 'Shareholder yield (Bahnsen): the shareholder yield from Stocks, dividends plus net buybacks over market cap (TTM), is at least 4%; a stock without the value, or while the feed has no such column, is no data',
  'b-beta': 'Low beta (Bahnsen): the beta is at most 0.85; a row without a beta is no data',
  'b-1099': '1099 only (Bahnsen): no K-1 partnerships, only holdings that send a 1099',
};

/** what a ready screen is for; a quality screen says it itself (app/quality-presets.ts), one of a single rule by the hint of the rule */
const screenHint = (id: string): string => (isQualityScreen(id) ? presetHint(id) || ruleHint(id) : t(HINTS[id] ?? ''));

/** the drafts without one screen's edit */
const without = (id: string): Record<string, ScreenDef> => {
  const drafts = { ...prefs.get().screenDrafts };
  delete drafts[id];
  return drafts;
};

const LIST = 'screens-list';
/** no morph of the page under the open panel: quick clicks in a row must not wait for it (ui/animate.ts) */
const AT_ONCE = { smooth: false } as const;

// a click on a row: the selection is what Positions shows now, the clicked screen joins or leaves it; true when it joined
function toggle(s: Screen): boolean {
  const now = prefs.get();
  const cur = shownScreens(now)?.screens ?? [];
  const on = !cur.some((x) => x.id === s.id);
  const next = on ? cur.concat(s) : cur.filter((x) => x.id !== s.id);
  // the second screen joins the first with AND; the switch can change it from there
  if (next.length === 0) clearScreen(false); else runScreens(next, cur.length < 2 ? 'AND' : now.screenOp, AT_ONCE);
  return on;
}

// an edit of a selected screen shows at once: the selection runs again after `change` with the record of before kept; `now` gives
// the ids it runs with
function rerun(id: string, change: () => void, now = (ids: string[]) => ids): void {
  const ids = (shownScreens()?.screens ?? []).map((s) => s.id);
  const older = prefs.get().screenBefore;
  change();
  if (ids.indexOf(id) < 0) return;
  const p = prefs.get();
  const all = allScreens(p.screensOwn, p.screenShared);
  const next = now(ids).map((x) => all.find((s) => s.id === x)).filter((s): s is Screen => !!s);
  // an edit may have made it too deep to join the others
  const fit = next.length > 1 ? next.filter((s) => canJoin(defOf(s, p.screenDrafts).tree)) : next;
  if (fit.length > 0) runScreens(fit, p.screenOp, { smooth: false, older }); else clearScreen(false);
}

export function ScreensPanel({ open, rating = false, onClose }: { open: boolean; rating?: boolean; onClose: () => void }) {
  // positionsOf: the Funds and Stocks of the Positions head card narrow the counter of every screen (the panel has none of its own);
  // the second line: what Positions shows, read by shownScreens
  const pr = usePrefs('screensOwn', 'screenShared', 'screenDrafts', 'positionsOf', 'screenPick', 'screenOp', 'filters', 'screenTree');
  usePrefs('tab', 'search', 'sort', 'hidden');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'list' | 'guide' | 'none'>('list');
  const [last, setLast] = useState<string | null>(null); // the screen added last, the chip to show
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  // the panel opens with the whole list and, with a mouse, the cursor in the field (a phone would pop its keyboard up)
  useLayoutEffect(() => {
    if (!open || rating) return;
    setView('list');
    setQuery('');
    if (finePointer()) field.current?.focus({ preventScroll: true });
  }, [open, rating]);
  useLayoutEffect(() => { const body = list.current?.closest('[data-panel-body]'); if (body) body.scrollTop = 0; }, [query, open]);

  const press = (s: Screen) => { const on = toggle(s); setLast((l) => (on ? s.id : l === s.id ? null : l)); };
  const setOp = (op: ScreenOp) => { const cur = shownScreens()?.screens ?? []; if (cur.length > 1) runScreens(cur, op, AT_ONCE); else setPrefs({ screenOp: op }); };
  const pressed = shownScreens();
  const picked = pressed?.screens ?? [];
  const ids = picked.map((s) => s.id);
  const state = pickState(picked.length, pr.filters, pr.screenTree);

  const rows = allScreens(pr.screensOwn, pr.screenShared).map((s) => {
    const def = defOf(s, pr.screenDrafts);
    const hint = s.shared ? t('A screen opened from a link or a file: Save as keeps it, Dismiss drops it') : s.own ? t('Your screen') : screenHint(s.id);
    const on = ids.indexOf(s.id) >= 0;
    // a screen too deep to sit under the joined root is off while another one is selected
    return { s, def, hint, on, off: !on && ids.length > 0 && !canJoin(def.tree), item: searchItem(s, hint) };
  });
  const hit = finePointer() ? firstHit(rows.filter((r) => !r.off).map((r) => r.item), query) : null;
  const groups = screenGroups(rows.filter((r) => matchesQuery(r.item.text, query)).map((r) => r.s));

  // the arrows walk the checkboxes, ↑ on the first goes back to the field
  const step = (row: Element | null, key: string): boolean => {
    const boxes = Array.from(list.current?.querySelectorAll<HTMLInputElement>('[data-pick] input:not(:disabled)') ?? []);
    const to = pickerStep(boxes.length, boxes.findIndex((b) => b.closest('[data-pick]') === row), key);
    if (to === null) return false;
    (to === 'field' ? field.current : boxes[to])?.focus();
    return true;
  };
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    const row = (e.target as HTMLElement).closest('[data-pick]');
    if (!row) return;
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); e.target.click(); }
    else if (step(row, e.key)) e.preventDefault();
  };

  const editor = (s: Screen, def: ScreenDef) => (
    <ScreenEditor id={s.id} name={s.shared || s.own ? s.name : t(s.name)} def={def} kind={pr.positionsOf} changed={!sameDef(def, s.def)} own={s.own} shared={!!s.shared}
      onChange={(d) => rerun(s.id, () => setPrefs({ screenDrafts: withDraft(prefs.get().screenDrafts, s, d) }))}
      onReset={() => rerun(s.id, () => setPrefs({ screenDrafts: without(s.id) }))}
      onSave={() => setPrefs({ screensOwn: prefs.get().screensOwn.map((o) => (o.id === s.id ? { ...o, def } : o)), screenDrafts: without(s.id) })}
      onSaveAs={(name) => {
        const own = prefs.get().screensOwn;
        const n = cleanName(name);
        if (!n) return;
        const id = newOwnId(own);
        const kept = { screensOwn: own.concat({ id, name: n, def }) };
        // a shared screen leaves its place at the top once it is kept; a selected one stays selected under its new name
        rerun(s.id, () => setPrefs(s.shared ? { ...kept, ...sharedPatch(prefs.get().screenDrafts, null) } : { ...kept, screenDrafts: without(s.id) }), (all) => all.map((x) => (x === s.id ? id : x)));
      }}
      onDismiss={() => { if (ids.indexOf(s.id) >= 0) press(s); setPrefs(sharedPatch(prefs.get().screenDrafts, null)); }}
      onDelete={() => { if (ids.indexOf(s.id) >= 0) press(s); setPrefs({ screensOwn: prefs.get().screensOwn.filter((o) => o.id !== s.id), screenDrafts: without(s.id) }); }} />
  );

  const top = (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <FilterField query={query} onQuery={setQuery} open={view === 'list'} onOpen={(o) => setView(o ? 'list' : 'none')} listId={LIST} field={field}
          onEnter={() => { const r = rows.find((x) => x.s.id === hit); if (r) press(r.s); }}
          onDown={() => { flushSync(() => setView('list')); step(null, 'ArrowDown'); }} />
        <div className="flex h-5 min-w-0 grow basis-72 items-center justify-between gap-3 text-xs">
          <div role="status" className="flex min-w-0 gap-1 overflow-hidden whitespace-nowrap text-muted" data-pick-state={state}>
            {state === 'none' ? t('Nothing selected') : state === 'hand' ? t('Filtered by hand, no screen is selected') : (
              <>
                <span className="flex-none font-medium text-slate-700 dark:text-slate-200">{t('Selected: {n}', { n: picked.length })}</span>
                <span aria-hidden>·</span>
                {pressed && <div className="min-w-0 *:truncate"><MatchCounter tree={pressed.def.tree} kind={pr.positionsOf} /></div>}
              </>
            )}
          </div>
          <button type="button" className="flex-none font-medium text-brand hover:underline" aria-expanded={view === 'guide'} onClick={() => setView(view === 'guide' ? 'list' : 'guide')} data-screens-guide-toggle>{t('How to combine')}</button>
        </div>
      </div>
      <PickedLine picked={picked} op={pr.screenOp} last={last} onRemove={press} />
    </div>
  );

  const found = (
    // the rows run to the panel's edges and keep the head's own side padding, so the checkbox stands under 🔍 (owner 2026-12-15:
    // "cant u see the problem with spacings?": the body's padding and the row's added up to twice the gutter)
    <div ref={list} id={LIST} role="group" aria-label={t('Screens')} className="-mx-[var(--panel-pad-x)] -my-2" onKeyDown={onKey}>
      {groups.length === 0 && <p className="px-[var(--panel-pad-x)] py-2 text-sm text-muted" data-no-match>{t('No match')}</p>}
      {groups.map((g) => (
        <section key={g.group} role="group" aria-label={t(g.label)} data-screen-group={g.group}>
          <div className="px-[var(--panel-pad-x)] pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wide text-muted">{t(g.label)}</div>
          <ul>
            {g.screens.map((s) => {
              const r = rows.find((x) => x.s.id === s.id)!;
              const name = screenLabel(s);
              return (
                <ScreenRow key={s.id} id={s.id} name={name} hint={r.off ? t('At most 3 levels of groups') : plainHint(name, r.hint)} picked={r.on} off={r.off} enter={hit === s.id} edited={!sameDef(r.def, s.def)} onToggle={() => press(s)}>
                  {editor(s, r.def)}
                </ScreenRow>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );

  return (
    <SlidePanel id={SCREENS_PANEL} open={open} title={rating ? t('Thresholds') : t('Screeners & Filters')} icon="🔍" onClose={onClose} sub={rating ? undefined : top}
      endTools={rating ? undefined : <><ScreenImport onImport={(s) => setPrefs(sharedPatch(prefs.get().screenDrafts, s))} />
        <CombinatorSwitch value={pr.screenOp} onChange={setOp} off={picked.length < 2} offHint={t('Select two or more screens to join them')} hint={t('Screens run together: AND keeps what every selected screen shows, OR what at least one shows. Sort: the first selected; columns: all of them, in the order of selection')} />
        <ScreensReset enabled={canClearPick(picked)} onReset={() => clearScreen(false)} /></>}>
      {rating ? <RatingThresholds />
        : view === 'guide' ? <QualityGuide onApply={(s) => { runScreens([s], prefs.get().screenOp, AT_ONCE); setLast(s.id); }} active={ids} />
          : view === 'list' ? found : undefined}
    </SlidePanel>
  );
}

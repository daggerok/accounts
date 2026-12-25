/// <reference lib="esnext" />
import { useState } from 'react';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { allScreens, cleanName, screenLabel, sharedPatch, canResetPills, resetPills, defOf, newOwnId, sameDef, screenApplied, withDraft, type Screen, type ScreenDef, type ScreenOp } from '../app/screens';
import { SCREENS_PANEL } from './IconButtons';
import { ScreenEditor } from './ScreenEditor';
import { CombinatorSwitch } from './CombinatorSwitch';
import { ScreenImport } from './ScreenImport';
import { ScreenPills } from './ScreenPills';
import { isQualityScreen, presetHint, ruleHint } from '../app/quality-presets';
import { matchesScreenQuery } from '../app/screen-search';
import { ScreensReset } from './ScreensReset';
import { RatingThresholds } from './RatingThresholds';
import { ScreenRow } from './ScreenRow';
import { QualityGuide } from './QualityGuide';
import { SlideFold } from './SlideFold';
import { clearScreen, runScreens, shownScreens } from './runScreens';
import { ScreenSearch } from './ScreenSearch';
import { SlidePanel } from './SlidePanel';
import { usePrefs } from './useStore';

// 🔍 Screens (owner 2026-12-14: "here we will be placing our preconfigured filters and screeners ... start and then add
// with small steps"): a panel that slides down under the tabs panel from 🔍 and back up on 🔍, ✕, Esc or a press on the
// page. The list of screens (ready ones in code, own ones from Save as), each opening its editable
// details (ui/ScreenRow.tsx, ui/ScreenEditor.tsx). Edits are kept in the browser as drafts (`screenDrafts`) until Save,
// Save as or Reset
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

export function ScreensPanel({ open, rating = false, onClose }: { open: boolean; rating?: boolean; onClose: () => void }) {
  // positionsOf: the Funds and Stocks of the Positions head card narrow the counter of every screen (the panel has none of its own)
  const pr = usePrefs('screensOwn', 'screenShared', 'screenDrafts', 'positionsOf', 'screenPick', 'screenOp');
  const view = usePrefs('tab', 'search', 'filters', 'sort', 'hidden', 'screenTree');
  const edit = (s: Screen, def: ScreenDef) => setPrefs({ screenDrafts: withDraft(prefs.get().screenDrafts, s, def) });
  // ▶ replaces the selection with its screen and closes the panel; the pills toggle in it and keep the panel open, so the next one is a press away
  const run = (screens: Screen[], op: ScreenOp, close: boolean) => { runScreens(screens, op); if (close) onClose(); };
  const applyScreen = (s: Screen) => run([s], prefs.get().screenOp, true);
  // a pill press: the selection is what Positions shows now (one screen as before, or the pick), the pressed one joins or leaves it
  const togglePill = (s: Screen) => {
    const now = prefs.get();
    const cur = shownScreens(now)?.screens ?? [];
    const next = cur.some((x) => x.id === s.id) ? cur.filter((x) => x.id !== s.id) : cur.concat(s);
    // the second screen joins the first with AND; the switch can change it from there
    if (next.length === 0) clearScreen(); else run(next, cur.length < 2 ? 'AND' : now.screenOp, false);
  };
  const setOp = (op: ScreenOp) => { const cur = shownScreens()?.screens ?? []; if (cur.length > 1) run(cur, op, false); else setPrefs({ screenOp: op }); };
  // ↺: every selected screen out at once; the same road as taking the last pill out by hand
  const resetAll = () => { if (resetPills(shownScreens()?.screens ?? []).length === 0) clearScreen(); };
  const [query, setQuery] = useState('');
  const [guide, setGuide] = useState(false);
  const pressed = shownScreens();
  const pressedIds = pressed ? pressed.screens.map((x) => x.id) : [];
  return (
    <SlidePanel id={SCREENS_PANEL} open={open} title={rating ? t('Thresholds') : t('Screeners & Filters')} icon="🔍" onClose={onClose} tools={rating ? undefined : <ScreenSearch query={query} onQuery={setQuery} />}
      endTools={rating ? undefined : <><ScreenImport onImport={(s) => setPrefs(sharedPatch(prefs.get().screenDrafts, s))} />
        <CombinatorSwitch value={pr.screenOp} onChange={setOp} off={pressedIds.length < 2} offHint={t('Select two or more screens to join them')} hint={t('Screens run together: AND keeps what every selected screen shows, OR what at least one shows. Sort: the first selected; columns: all of them, in the order of selection')} />
        <ScreensReset enabled={canResetPills(pressed?.screens ?? [])} onReset={resetAll} /></>}>
      {rating ? <RatingThresholds /> : <>
      {/* the rows run to the panel's edges and keep the head's own side padding, so ▶ stands under 🔍 and the chevron under ✕ (owner
          2026-12-15: "cant u see the problem with spacings?": the body's padding and the row's added up to twice the gutter) */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1"><ScreenPills screens={pr.screensOwn} shared={pr.screenShared} drafts={pr.screenDrafts} picked={pressedIds} onToggle={togglePill} /></div>
      </div>
      <button type="button" className="mb-4 self-start text-xs font-medium text-brand hover:underline" aria-expanded={guide} aria-controls="screens-quality-guide" onClick={() => setGuide(!guide)} data-screens-guide-toggle>{t('How to use & combine filters')}</button>
      <SlideFold id="screens-quality-guide" open={guide}>{guide && <QualityGuide onApply={(s) => run([s], prefs.get().screenOp, false)} active={pressedIds} />}</SlideFold>
      <ul aria-label={t('Screens')} className="-mx-[var(--panel-pad-x)] -my-2">
        {allScreens(pr.screensOwn, pr.screenShared).map((s) => {
          const def = defOf(s, pr.screenDrafts);
          const hint = s.shared ? t('A screen opened from a link or a file: Save as keeps it, Dismiss drops it') : s.own ? t('Your screen') : screenHint(s.id);
          if (!matchesScreenQuery(screenLabel(s), hint, query)) return null;
          return (
            <ScreenRow key={s.id} id={s.id} name={screenLabel(s)} hint={hint}
              applied={pressedIds.length > 1 ? pressedIds.indexOf(s.id) >= 0 : screenApplied(def, view)} onApply={() => applyScreen(s)}>
              <ScreenEditor id={s.id} name={s.shared || s.own ? s.name : t(s.name)} def={def} kind={pr.positionsOf} changed={!sameDef(def, s.def)} own={s.own} shared={!!s.shared} onChange={(d) => edit(s, d)}
                onReset={() => setPrefs({ screenDrafts: without(s.id) })}
                onSave={() => setPrefs({ screensOwn: prefs.get().screensOwn.map((o) => (o.id === s.id ? { ...o, def } : o)), screenDrafts: without(s.id) })}
                onSaveAs={(name) => {
                  const own = prefs.get().screensOwn;
                  const n = cleanName(name);
                  if (!n) return;
                  const kept = { screensOwn: own.concat({ id: newOwnId(own), name: n, def }) };
                  // a shared screen leaves its place at the top once it is kept
                  setPrefs(s.shared ? { ...kept, ...sharedPatch(prefs.get().screenDrafts, null) } : { ...kept, screenDrafts: without(s.id) });
                }}
                onDismiss={() => setPrefs(sharedPatch(prefs.get().screenDrafts, null))}
                onDelete={() => setPrefs({ screensOwn: prefs.get().screensOwn.filter((o) => o.id !== s.id), screenDrafts: without(s.id) })} />
            </ScreenRow>
          );
        })}
      </ul>
      </>}
    </SlidePanel>
  );
}

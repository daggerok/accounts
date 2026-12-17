/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { DEFAULT_PREFS, prefs, setPrefs } from '../app/prefs';
import { allScreens, cleanName, screenLabel, sharedPatch, clearedView, defOf, newOwnId, sameDef, appliedScreen, screenApplied, takeBefore, viewOf, withDraft, type Screen, type ScreenDef } from '../app/screens';
import { animate } from './animate';
import { SCREENS_PANEL } from './IconButtons';
import { ScreenEditor } from './ScreenEditor';
import { ScreenImport } from './ScreenImport';
import { ScreenPills } from './ScreenPills';
import { ScreenRow } from './ScreenRow';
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
  'no-trap': 'No Dividends Trap: a dividend, no Dividends Trap, no fundamental trap and no K-1 partnership, the highest rate first. Funds have no fundamentals and are left out: remove the rule Fundamental dividend trap to see them',
  k1: 'K-1 in portfolio: held partnerships that send a Schedule K-1, the largest first: candidates to sell',
  quality: 'Quality Dividend Compounders: a dividend grown 10 years in a row, 5-year growth of 5% and more, payout up to 75%, free cash flow positive 5 years, no trap, no K-1',
  steady: 'Steady Base & FCF Growth: a steady monthly base (lows hold, range within 15%) and free cash flow growing 5% a year, no K-1',
};

/** the drafts without one screen's edit */
const without = (id: string): Record<string, ScreenDef> => {
  const drafts = { ...prefs.get().screenDrafts };
  delete drafts[id];
  return drafts;
};

export function ScreensPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  // positionsOf: the Funds and Stocks of the Positions head card narrow the counter of every screen (the panel has none of its own)
  const pr = usePrefs('screensOwn', 'screenShared', 'screenDrafts', 'positionsOf');
  const view = usePrefs('tab', 'search', 'filters', 'sort', 'hidden', 'screenTree');
  const edit = (s: Screen, def: ScreenDef) => setPrefs({ screenDrafts: withDraft(prefs.get().screenDrafts, s, def) });
  // ▶ and the quick pills: the screen as the list shows it (its draft included); what it turns on is recorded, so Clear Filters undoes
  // only that; a screen applied over another adds to it
  const applyScreen = (s: Screen) => {
    const now = prefs.get();
    const def = defOf(s, now.screenDrafts);
    const before = takeBefore(def, now, appliedScreen(now.screensOwn, now.screenDrafts, now, now.screenShared) ? now.screenBefore : null);
    animate(() => setPrefs({ ...viewOf(def, now.hidden, now.sort), screenBefore: before }));
    onClose();
  };
  const clearScreen = () => { animate(() => setPrefs(clearedView(prefs.get(), DEFAULT_PREFS))); onClose(); };
  const applied = appliedScreen(pr.screensOwn, pr.screenDrafts, view, pr.screenShared);
  return (
    <SlidePanel id={SCREENS_PANEL} open={open} title={t('Screeners & Filters')} icon="🔍" onClose={onClose}>
      {/* the rows run to the panel's edges and keep the head's own side padding, so ▶ stands under 🔍 and the chevron under ✕ (owner
          2026-12-15: "cant u see the problem with spacings?": the body's padding and the row's added up to twice the gutter) */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1"><ScreenPills screens={pr.screensOwn} shared={pr.screenShared} appliedId={applied ? applied.id : null} onApply={applyScreen} onClear={clearScreen} /></div>
        <ScreenImport onImport={(s) => setPrefs(sharedPatch(prefs.get().screenDrafts, s))} />
      </div>
      <ul aria-label={t('Screens')} className="-mx-[var(--panel-pad-x)] -my-2">
        {allScreens(pr.screensOwn, pr.screenShared).map((s) => {
          const def = defOf(s, pr.screenDrafts);
          return (
            <ScreenRow key={s.id} id={s.id} name={screenLabel(s)} hint={s.shared ? t('A screen opened from a link or a file: Save as keeps it, Dismiss drops it') : s.own ? t('Your screen') : t(HINTS[s.id] ?? '')}
              applied={screenApplied(def, view)} onApply={() => applyScreen(s)}>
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
    </SlidePanel>
  );
}

/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { allScreens, cleanName, defOf, newOwnId, sameDef, appliedScreen, screenApplied, takeBefore, viewOf, withDraft, type Screen, type ScreenDef } from '../app/screens';
import { animate } from './animate';
import { SCREENS_PANEL } from './IconButtons';
import { KindFilter } from './KindFilter';
import { ScreenEditor } from './ScreenEditor';
import { ScreenRow } from './ScreenRow';
import { SlidePanel } from './SlidePanel';
import { usePrefs } from './useStore';

// 🔍 Screens (owner 2026-12-14: "here we will be placing our preconfigured filters and screeners ... start and then add
// with small steps"): a panel that slides down under the tabs panel from 🔍 and back up on 🔍, ✕, Esc or a press on the
// page. Funds and Stocks, both on by default, the pills of the Summary cards (owner 2026-12-14), saved per browser as
// `screensOf`; under them the list of screens (ready ones in code, own ones from Save as), each opening its editable
// details (ui/ScreenRow.tsx, ui/ScreenEditor.tsx). Edits are kept in the browser as drafts (`screenDrafts`) until Save,
// Save as or Reset
const HINTS: Record<string, string> = {
  drips: 'DRIPs: shares with a dividend and DRIP $ above 0, smallest DRIP $ first',
  trap: 'Dividends Trap: Dist. rate above 8 and Total % below -10, the worst loss first: candidates to sell',
  'no-trap': 'No Dividends Trap: a dividend, Dist. rate up to 8 and Total % from -10, the highest rate first',
};

/** the drafts without one screen's edit */
const without = (id: string): Record<string, ScreenDef> => {
  const drafts = { ...prefs.get().screenDrafts };
  delete drafts[id];
  return drafts;
};

export function ScreensPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pr = usePrefs('screensOf', 'screensOwn', 'screenDrafts');
  const view = usePrefs('tab', 'search', 'filters', 'sort', 'hidden');
  const edit = (s: Screen, def: ScreenDef) => setPrefs({ screenDrafts: withDraft(prefs.get().screenDrafts, s, def) });
  return (
    <SlidePanel id={SCREENS_PANEL} open={open} title={t('Screeners & Filters')} icon="🔍" onClose={onClose}
      end={<KindFilter value={pr.screensOf} label={t('Screens of')} onChange={(v) => animate(() => setPrefs({ screensOf: v }))} />}>
      {/* the rows run to the panel's edges and keep the head's own side padding, so ▶ stands under 🔍 and the chevron under ✕ (owner
          2026-12-15: "cant u see the problem with spacings?": the body's padding and the row's added up to twice the gutter) */}
      <ul aria-label={t('Screens')} className="-mx-[var(--panel-pad-x)] -my-2">
        {allScreens(pr.screensOwn).map((s) => {
          const def = defOf(s, pr.screenDrafts);
          return (
            <ScreenRow key={s.id} id={s.id} name={s.own ? s.name : t(s.name)} hint={s.own ? t('Your screen') : t(HINTS[s.id] ?? '')}
              applied={screenApplied(def, view)} onApply={() => {
                const now = prefs.get();
                // what this screen turns on is recorded, so Clear Filters undoes only that; a screen applied over another adds to it
                const before = takeBefore(def, now, appliedScreen(now.screensOwn, now.screenDrafts, now) ? now.screenBefore : null);
                animate(() => setPrefs({ ...viewOf(def, now.hidden, now.sort), screenBefore: before }));
                onClose();
              }}>
              <ScreenEditor id={s.id} def={def} changed={!sameDef(def, s.def)} own={s.own} onChange={(d) => edit(s, d)}
                onReset={() => setPrefs({ screenDrafts: without(s.id) })}
                onSave={() => setPrefs({ screensOwn: prefs.get().screensOwn.map((o) => (o.id === s.id ? { ...o, def } : o)), screenDrafts: without(s.id) })}
                onSaveAs={(name) => {
                  const own = prefs.get().screensOwn;
                  const n = cleanName(name);
                  if (n) setPrefs({ screensOwn: own.concat({ id: newOwnId(own), name: n, def }), screenDrafts: without(s.id) });
                }}
                onDelete={() => setPrefs({ screensOwn: prefs.get().screensOwn.filter((o) => o.id !== s.id), screenDrafts: without(s.id) })} />
            </ScreenRow>
          );
        })}
      </ul>
    </SlidePanel>
  );
}

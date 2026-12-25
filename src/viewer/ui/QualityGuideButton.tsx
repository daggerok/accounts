/// <reference lib="esnext" />
import { useRef, useState } from 'react';
import { t } from '../app/i18n';
import { QualityGuide } from './QualityGuide';
import { runScreens, shownScreens } from './runScreens';
import { usePrefs } from './useStore';
import { Zoom } from './Zoom';

// The guide of the quality filters from the Positions head: a window over the page, so the table keeps its place and height; a
// combination applied from it is a screen of Positions, the same as a press in the 🔍 panel, and closes the window
export function QualityGuideButton() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={box} type="button" className="hit rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700" title={t('How to use & combine filters')} onClick={() => setOpen(true)} data-quality-guide-open>{t('Quality guide')}</button>
      <Zoom open={open} title={t('How to use & combine filters')} origin={box} onClose={() => setOpen(false)}>{open && <Applied onDone={() => setOpen(false)} />}</Zoom>
    </>
  );
}

function Applied({ onDone }: { onDone: () => void }) {
  usePrefs('tab', 'search', 'filters', 'sort', 'hidden', 'screenTree', 'screenPick', 'screenOp');
  return <QualityGuide active={(shownScreens()?.screens ?? []).map((s) => s.id)} onApply={(s) => { runScreens([s], 'AND'); onDone(); }} />;
}

import { useLayoutEffect, useRef, useState } from 'react';
import { hasSwitch, summaryMode } from '../app/combined';
import { t } from '../app/i18n';
import { SUMMARY_VIEWS, setPrefs } from '../app/prefs';
import { wordsFit } from '../app/switch-words';
import { PHONE_QUERY, useMedia } from './useMedia';
import { Pills, TRACK, segmentClass } from './Pills';
import { animate } from './animate';
import { usePref } from './useStore';

/** the letter on the pill, the full name (aria-label and the head of the tooltip) and what the view shows */
const VIEW = {
  combined: () => ({ letter: 'C', name: t('Combined'), line: t('Fidelity and the 401k summed into one set of numbers, then what cannot be combined') }),
  separate: () => ({ letter: 'S', name: t('Separate'), line: t('The Fidelity cards, then the 401k cards, each with its own numbers') }),
};

/**
 * Combined | Separate of the Summary with both Fidelity and the 401k in the scope, in the tabs panel on the right after
 * "As of". The pills are C and S, so the panel stays one row on a wide screen (owner 2026-12-25); on a phone, where the
 * two have a line of their own, the pills are the words if they fit it (app/switch-words.ts, measured on an unseen copy;
 * owner 2026-12-27). Each tells its full name and what it shows in its tooltip. One source alone draws nothing
 * (app/combined.ts hasSwitch)
 */
export function SummaryViewSwitch({ have }: { have: { fidelity: boolean; k401: boolean } }) {
  const view = usePref('summaryView');
  const phone = useMedia(PHONE_QUERY);
  const box = useRef<HTMLDivElement>(null);
  const sizer = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(false);
  // after every draw, and when the line or a text changes its width (another language, date or window)
  useLayoutEffect(() => {
    const line = box.current?.closest<HTMLElement>('[data-as-of-line]');
    const asOf = line?.querySelector<HTMLElement>('[data-scope-title]');
    const copy = sizer.current;
    if (!line || !asOf || !copy) return undefined;
    const measure = () => setFits(wordsFit({ line: line.clientWidth, asOf: asOf.getBoundingClientRect().width, gap: parseFloat(getComputedStyle(line).columnGap) || 0, words: copy.getBoundingClientRect().width }));
    measure();
    if (typeof ResizeObserver !== 'function') return undefined;
    const watch = new ResizeObserver(measure);
    for (const el of [line, asOf, copy]) watch.observe(el);
    return () => watch.disconnect();
  });
  if (!hasSwitch(summaryMode(have, view))) return null;
  const words = phone && fits;
  return (
    <div ref={box} className="relative flex items-center" data-summary-view>
      {phone && (
        <span className="invisible absolute h-0 w-0 overflow-hidden" aria-hidden>
          <span ref={sizer} className={`flex w-max ${TRACK}`}>{SUMMARY_VIEWS.map((v) => <span key={v} className={segmentClass(false)}>{VIEW[v]().name}</span>)}</span>
        </span>
      )}
      <Pills items={SUMMARY_VIEWS} value={view} label={t('Fidelity and the 401k')} labelOf={(v) => VIEW[v]()[words ? 'name' : 'letter']} nameOf={(v) => VIEW[v]().name}
        tipOf={(v) => <><b>{VIEW[v]().name}</b><span>{VIEW[v]().line}</span></>} onChange={(v) => animate(() => setPrefs({ summaryView: v }))} />
    </div>
  );
}

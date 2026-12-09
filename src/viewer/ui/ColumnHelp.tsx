/// <reference lib="esnext" />
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { openGuide, type GuideAsk } from '../app/guide';
import { t } from '../app/i18n';
import { Tip } from './Tip';

// What a column shows, where its name stands (owner 2026-12-09: "I think we had some kind of tooltips before describing
// what each column is about", "tooltips are good idea to bring back as it was before", "I would rather see how we are
// jumping into the guide section with this searches when we do click"): the column's explanation in the themed tooltip
// of the app (ui/Tip.tsx) while the pointer rests on the name or on its ⓘ, or the keys bring the focus to the ⓘ; a click
// or a tap on the ⓘ opens the Guide at the column's entry (app/guide.ts openGuide). The name keeps its own click (a sort
// in a table head, a tick in the columns window): the tooltip lets the pointer through. On a desktop the ⓘ shows on hover
// and on a key focus, on a touch screen it always shows (index.css .guide-link), there is no hover there
// Used by every table head (TypedHead.tsx) and every row of the Positions columns window (ColumnPicker.tsx)

const REST_MS = 300; // the pointer rests on the name this long before the tooltip shows, so a pass over the heads shows nothing
const TIP_W = 320;

/** the ⓘ: a small ring with an i, like the ? of How it is computed */
const RING = 'grid size-3 place-items-center rounded-full border border-current text-[0.5rem] font-semibold not-italic leading-none';

/**
 * `children` gets the id of the tooltip while it shows, for the name's aria-describedby. `ask`: where the ⓘ jumps in the
 * Guide; without it there is no ⓘ, the name alone shows the tooltip. `overlay`: the ⓘ takes no room, it hangs at the top
 * right corner of the name like a footnote mark, over the head's top padding (a table head, whose width is measured from
 * the name, so the ⓘ never widens a column or moves its sort arrow); else it stands at the end of the line
 */
export function ColumnHelp({ hint, ask, name, overlay, className = '', children }: { hint?: string; ask?: GuideAsk; name: string; overlay?: boolean; className?: string; children: (describedBy: string | undefined) => ReactNode }) {
  const [shown, setShown] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = useId();
  const show = (wait: number) => { clearTimeout(timer.current); if (wait) timer.current = setTimeout(() => setShown(true), wait); else setShown(true); };
  const hide = () => { clearTimeout(timer.current); setShown(false); };
  useEffect(() => {
    if (!shown) return undefined;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', hide, true);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('scroll', hide, true); };
  }, [shown]);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!hint) return <>{children(undefined)}</>;
  const link = ask && (
    <button type="button" className={`guide-link hit flex-none text-muted [--hit-x:6px] hover:text-brand-strong ${overlay ? 'absolute -right-3.5 -top-2' : ''}`} aria-label={t('{name} in the Guide', { name })}
      aria-describedby={shown ? id : undefined} data-tip-open={shown ? '' : undefined} data-guide-link={ask.target}
      onFocus={() => { if (document.documentElement.hasAttribute('data-keys')) show(0); }} onBlur={hide}
      onClick={(e) => { e.stopPropagation(); hide(); openGuide(ask); }}>
      <span aria-hidden className={RING}>i</span>
    </button>
  );
  return (
    <span ref={box} className={`guide-host ${overlay ? 'relative' : ''} ${className}`} data-column-help
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') show(REST_MS); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') hide(); }}>
      {children(shown ? id : undefined)}
      {link}
      {shown && (
        <Tip id={id} anchor={box.current} width={TIP_W} passive data-column-tip>
          <span className="whitespace-pre-line">{hint}</span>
          {ask && <span className="text-muted" data-column-tip-guide>{t('ⓘ opens it in the Guide')}</span>}
        </Tip>
      )}
    </span>
  );
}

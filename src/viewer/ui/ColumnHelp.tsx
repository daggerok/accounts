/// <reference lib="esnext" />
import { useId, useRef, useState, type ReactNode } from 'react';
import { openGuide, type GuideAsk } from '../app/guide';
import { t } from '../app/i18n';
import { noHover, tapOpens } from '../app/tap-link';
import { useOutsidePress } from './useOutsidePress';
import { Tip } from './Tip';
import { useRestTip } from './useRestTip';

// What a column shows, where its name stands (owner 2026-12-09: "I think we had some kind of tooltips before describing
// what each column is about", "tooltips are good idea to bring back as it was before", "I would rather see how we are
// jumping into the guide section with this searches when we do click"): the column's explanation in the themed tooltip
// of the app (ui/Tip.tsx) while the pointer rests on the name or on its ⓘ, or the keys bring the focus to the ⓘ; a click
// on the ⓘ opens the Guide at the column's entry (app/guide.ts openGuide), on a touch screen the second tap does: the
// first one shows the explanation (owner 2026-12-27). The name keeps its own click (a sort
// in a table head, a tick in the columns window): the tooltip lets the pointer through. On a desktop the ⓘ shows on hover
// and on a key focus, on a touch screen it always shows (index.css .guide-link), there is no hover there
// Used by every table head (TypedHead.tsx) and every row of the Positions columns window (ColumnPicker.tsx)

const TIP_W = 320;

/** the ⓘ: a small ring with an i, like the ? of How it is computed */
const RING = 'grid size-3 place-items-center rounded-full border border-current text-[0.5rem] font-semibold not-italic leading-none';

/**
 * `children` gets the id of the tooltip while it shows, for the name's aria-describedby. `ask`: where the ⓘ jumps in the
 * Guide; without it there is no ⓘ, the name alone shows the tooltip. `overlay`: the ⓘ takes no room, it hangs at the top
 * right corner of the name like a footnote mark, over the head's top padding (a table head, whose width is measured from
 * the name, so the ⓘ never widens a column or moves its sort arrow); else it stands at the end of the line
 */
export function ColumnHelp({ hint, ask, name, overlay, tight, className = '', children }: { hint?: string; ask?: GuideAsk; name: string; overlay?: boolean; /** a right aligned name ends at the cell padding: its ⓘ hangs less, so the next cell never covers it */ tight?: boolean; className?: string; children: (describedBy: string | undefined) => ReactNode }) {
  const { shown, show, rest, hide } = useRestTip();
  const box = useRef<HTMLSpanElement>(null);
  const id = useId();
  const info = useRef<HTMLButtonElement>(null);
  // a touch screen: the first tap on the ⓘ shows the explanation, the second one opens the Guide (app/tap-link.ts). Such
  // a tooltip closes on a press elsewhere, another column's ⓘ among them
  const [tapped, setTapped] = useState(false);
  const close = () => { setTapped(false); hide(); };
  useOutsidePress([info], close, shown && tapped);
  if (!hint) return <>{children(undefined)}</>;
  const link = ask && (
    <button ref={info} type="button" className={`guide-link hit flex-none text-muted [--hit-x:6px] hover:text-brand-strong ${overlay ? `absolute -top-2 ${tight ? '-right-2' : '-right-3.5'}` : ''}`} aria-label={t('{name} in the Guide', { name })}
      aria-describedby={shown ? id : undefined} data-tip-open={shown ? '' : undefined} data-guide-link={ask.target}
      onFocus={() => { if (document.documentElement.hasAttribute('data-keys')) show(); }} onBlur={close}
      onClick={(e) => { e.stopPropagation(); if (tapOpens(noHover(), shown)) { close(); openGuide(ask); } else { setTapped(true); show(); } }}>
      <span aria-hidden className={RING}>i</span>
    </button>
  );
  return (
    <span ref={box} className={`guide-host ${overlay ? 'relative' : ''} ${className}`} data-tips data-column-help
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') rest(); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') hide(); }}>
      {children(shown ? id : undefined)}
      {link}
      {shown && (
        <Tip id={id} anchor={box.current} width={TIP_W} passive={!tapped} data-column-tip>
          <span className="whitespace-pre-line">{hint}</span>
          {ask && <span className="text-muted" data-column-tip-guide>{tapped ? t('Tap ⓘ again to open it in the Guide') : t('ⓘ opens it in the Guide')}</span>}
        </Tip>
      )}
    </span>
  );
}

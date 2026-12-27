/// <reference lib="esnext" />
import { useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Tip } from './Tip';
import { useOutsidePress } from './useOutsidePress';
import { useRestTip } from './useRestTip';

/**
 * Words that explain themselves in the themed tooltip (ui/Tip.tsx): while the mouse rests on them or the keys bring the
 * focus to them, and on a tap or a click, which a second one or a press elsewhere closes (the second click of a double
 * click, which selects a word, closes nothing). Used by every card title (ui/CardHead.tsx) and, on a touch screen, by
 * "As of" (ui/AsOf.tsx)
 */
export function HintButton({ hint, width, tipData, className = '', children, ...button }: { hint: ReactNode; width?: number; tipData?: { [k: `data-${string}`]: boolean }; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement> & { [k: `data-${string}`]: string | boolean | undefined }) {
  const { shown, show, rest, hide } = useRestTip();
  const ref = useRef<HTMLButtonElement>(null);
  const tapped = useRef(false);
  const id = useId();
  useOutsidePress([ref], () => { tapped.current = false; hide(); }, shown);
  return (
    <>
      <button {...button} ref={ref} type="button" data-tips className={`outline-none keys-focus:underline ${className}`} aria-describedby={shown ? id : undefined}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') rest(); }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') { tapped.current = false; hide(); } }}
        onFocus={() => { if (document.documentElement.hasAttribute('data-keys')) show(); }}
        onBlur={() => { tapped.current = false; hide(); }}
        onClick={(e) => { if (e.detail > 1) return; tapped.current = !tapped.current; if (tapped.current) show(); else hide(); }}>{children}</button>
      {shown && (
        <Tip id={id} anchor={ref.current} width={width} {...tipData}>
          <span className="whitespace-pre-line text-left font-normal">{hint}</span>
        </Tip>
      )}
    </>
  );
}

/// <reference lib="esnext" />
import { useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Tip } from './Tip';
import { useRestTip } from './useRestTip';

/**
 * A pill (ui/Pills.tsx) that explains itself in the app's themed tooltip (ui/Tip.tsx): while the mouse rests on it, or
 * the keys bring the focus to it; a click or a tap closes it. For a pill named by a letter (owner 2026-12-25: C and S
 * for Combined and Separate, "but tool tips should show what is it properly")
 */
export function TipPill({ tip, onClick, children, ...button }: { tip: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const { shown, show, rest, hide } = useRestTip();
  const ref = useRef<HTMLButtonElement>(null);
  const id = useId();
  return (
    <>
      <button {...button} ref={ref} type="button" data-tips aria-describedby={shown ? id : undefined}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') rest(); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') hide(); }}
        onFocus={() => { if (document.documentElement.hasAttribute('data-keys')) show(); }} onBlur={hide}
        onClick={(e) => { hide(); onClick?.(e); }}>{children}</button>
      {shown && <Tip id={id} anchor={ref.current} width={288} passive data-pill-tip>{tip}</Tip>}
    </>
  );
}

import { frameLoadingLook, type FrameState } from '../app/frame-loading';

// Over a frame or a chart while it loads (owner 2026-12-08: "it would be nice to show a spinner or so, some kind of stuff
// which will tell us to wait"): the card colour over the whole box and a spinner in the palette's accent in the middle, its
// line for a screen reader only (owner 2026-12-09: "can u leave only spinners"); for no data or a failure the line alone,
// seen. The box around it is `relative`; nothing in it takes the focus.
// app/frame-loading.ts holds the rules, the spinner is index.css `.frame-spinner` (slower with reduced motion)
export function FrameLoading({ state, text }: { state: FrameState; text: string }) {
  const look = frameLoadingLook(state);
  if (!look.shown) return null;
  return (
    <div role="status" aria-live="polite" className="absolute inset-0 z-[1] flex select-none flex-col items-center justify-center gap-3 rounded-lg bg-surface p-4 text-center text-sm text-slate-600 dark:text-slate-300" data-frame-loading={state}>
      {look.spinner && <span className="frame-spinner" aria-hidden />}
      <span className={look.words ? undefined : 'sr-only'}>{text}</span>
    </div>
  );
}

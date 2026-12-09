// A chart's own ⤢ or ⤡ (ui/Fundamentals.tsx): a small square over the top right corner of its price scale, on the chart's
// dark or light card. Not seen, not reached by Tab nor the mouse until its chart has shown (`ready`), then it fades in with
// the chart's frame (owner 2026-12-09: "leave only spinners and then everything is ready - fade in each part", index.css
// .until-ready); its room never changes
const PANE_BUTTON = 'until-ready absolute right-1 top-1 z-10 grid h-7 w-7 place-items-center rounded-md bg-white/80 text-slate-600 outline-none hover:text-slate-900 keys-focus:text-brand dark:bg-slate-900/80 dark:text-slate-300 dark:hover:text-white';

export function PaneButton({ ready, label, onClick, children, ...data }: { ready: boolean; label: string; onClick: () => void; children: React.ReactNode } & Record<`data-${string}`, string | boolean>) {
  return (
    <button type="button" className={PANE_BUTTON} title={label} aria-label={label} onClick={onClick} data-waiting={ready ? undefined : ''} {...data}>{children}</button>
  );
}

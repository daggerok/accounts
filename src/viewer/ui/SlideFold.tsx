/// <reference lib="esnext" />
// A block that slides down and back up under its title row (pattern slide-down-panels, CSS .slide-wrap: 0fr -> 1fr, no
// measuring). Folded it is inert, so Tab skips its fields until the button that owns it (aria-controls = id) opens it
export function SlideFold({ id, open, children }: { id: string; open: boolean; children: React.ReactNode }) {
  return (
    <div id={id} className={`slide-wrap -mb-3 ${open ? 'open !mb-0' : ''}`} inert={!open} data-fold={id} data-open={open ? 'yes' : 'no'}>
      <div className="slide-inner">{children}</div>
    </div>
  );
}

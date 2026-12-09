/// <reference lib="esnext" />
// when the fundamentals window starts loading the ticker page behind its charts (owner 2026-12-08: "right after we loadded
// trading view chart we must start preload othrs"): once every chart on screen has shown (loaded, failed or timed out).
// The same moment shows the borders between the charts (owner 2026-12-09: "leave only spinners and then everything is
// ready - fade in each part"), so no empty boxes are dragged
export function preloadPage(shown: readonly string[], done: ReadonlySet<string>): boolean {
  return shown.every((iv) => done.has(iv));
}

/** the charts that have shown, with `iv` added: the same set when it is in already, so nothing draws again */
export function markShown(done: ReadonlySet<string>, iv: string): ReadonlySet<string> {
  return done.has(iv) ? done : new Set(done).add(iv);
}

/** the charts that have shown, without `iv` (it is drawn again: ↺, a new theme, or put back on screen); the same set when it was not in */
export function markLoading(done: ReadonlySet<string>, iv: string): ReadonlySet<string> {
  if (!done.has(iv)) return done;
  const next = new Set(done);
  next.delete(iv);
  return next;
}

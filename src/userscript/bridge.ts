/// <reference lib="esnext" />
/**
 * a message the viewer page posted itself, not a page that frames the viewer. In Tampermonkey's sandbox `window` is a
 * wrapper that never equals the page's window (seen 2026-11-30: every Save of a login was dropped by `e.source ===
 * window`), so the check is by shape and never compares the sandbox's own window: the viewer is not in a frame
 * (`frameElement` is null; a page of this origin that frames it would see an element), and the sender is a top window
 * (its parent is itself), so a child frame inside the viewer is not listened to. Another origin is refused before (e.origin)
 */
export function fromThisPage(e: { source: unknown }, self: { frameElement: unknown } = window): boolean {
  const src = e.source as { parent?: unknown } | null;
  return self.frameElement == null && !!src && src.parent === src;
}

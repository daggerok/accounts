/// <reference lib="esnext" />
/**
 * Keys pressed inside the frames of `root` reach `onKey` too (owner 2026-12-03: "why esc doesnt work here?" - after a
 * click on a tab of the Stocks page in the Fundamentals window the focus was inside its frame, and a frame keeps its own
 * keys). A frame of this site (the Stocks page) is listened to after every load of its page; one of another site
 * (TradingView) cannot be listened to, the browser refuses it. Returns what stops listening
 */
export function frameKeys(root: HTMLElement, onKey: (e: KeyboardEvent) => void): () => void {
  const hooked = new Set<Window>();
  const hook = (f: HTMLIFrameElement): void => {
    const w = f.contentWindow;
    if (!w) return;
    // a new page in the frame has a new window inside the same handle: adding again is harmless, the same listener is kept once
    try { w.addEventListener('keydown', onKey); hooked.add(w); } catch { /* another site */ }
  };
  const onLoad = (e: Event): void => { if (e.target instanceof HTMLIFrameElement) hook(e.target); };
  root.addEventListener('load', onLoad, true);
  root.querySelectorAll('iframe').forEach(hook);
  return () => {
    root.removeEventListener('load', onLoad, true);
    hooked.forEach((w) => { try { w.removeEventListener('keydown', onKey); } catch { /* gone */ } });
  };
}

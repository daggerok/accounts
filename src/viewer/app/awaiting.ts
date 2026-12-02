/// <reference lib="esnext" />
/**
 * Waiting for the script's fresh read after a reload of the viewer (owner 2026-12-02: the 👀 "blinking while we are
 * waiting for the data after refresh ... until its not yet received", "while we are only waiting for updates from
 * userscript after refresh"): from the sync the reload asks for until a dataset read after that moment arrives, and
 * never longer than AWAIT_MS (a closed Fidelity tab or a failed read must not keep it blinking)
 */
export const AWAIT_MS = 3 * 60 * 1000;
export function awaitingNow(since: number | null, builtAt: string | null | undefined, now: number): boolean {
  if (since === null || now - since >= AWAIT_MS) return false;
  const built = builtAt ? Date.parse(builtAt) : NaN;
  return !(built >= since);
}

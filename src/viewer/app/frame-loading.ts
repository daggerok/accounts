/// <reference lib="esnext" />
// What a framed page or chart shows while it loads (owner 2026-12-08 on the Fundamentals window: "when data is loading i
// dont know, it would be nice to show a spinner ... now it can appears and we dont know if it was loading or there are no
// data"): a spinner and one line until the frame has its data, a plain note when it has none or could not load
// (ui/FrameLoading.tsx draws it). The Stocks ticker page in embed mode says how it goes in a message to its parent,
// `{ source: 'stocks-embed', ticker, state }` (Stocks core/ticker embedMessage); a Stocks build from before that message
// says nothing, so a while after the frame's own load the spinner goes away by itself

export type FrameState = 'loading' | 'ready' | 'empty' | 'error';
const STATES: readonly FrameState[] = ['loading', 'ready', 'empty', 'error'];

/** the source name of the Stocks embed messages */
const EMBED_SOURCE = 'stocks-embed';
/** how long after the frame's load the spinner waits for a first message before it goes away (an older Stocks build) */
export const FRAME_FALLBACK_MS = 15000;

/**
 * The state a message of the Stocks embed reports for `ticker`, or null: another kind of message, another ticker (a
 * company opened from inside the page), or another origin than `allowed` (the Stocks site). The caller also checks that
 * it came from its own frame (event.source)
 */
export function readEmbedState(data: unknown, origin: string, ticker: string, allowed: string): FrameState | null {
  if (origin !== allowed || !data || typeof data !== 'object') return null;
  const m = data as { source?: unknown; ticker?: unknown; state?: unknown };
  if (m.source !== EMBED_SOURCE || typeof m.ticker !== 'string' || m.ticker.toUpperCase() !== ticker.toUpperCase()) return null;
  return STATES.find((s) => s === m.state) ?? null;
}

/**
 * why the Stocks ticker page sends the window back to the chart: its Chart pill, a pull past its top, or past its end.
 * `from: 'top'` now comes only from a Stocks build that does not know `top: 'scroll'` (app/embed-tabs.ts hostHead): a newer
 * one lets the scroll chain out of its top into the window
 */
export type EmbedGoFrom = 'tab' | 'top' | 'bottom';
const GO_FROM: readonly EmbedGoFrom[] = ['tab', 'top', 'bottom'];

/**
 * The way back to the chart a Stocks embed message asks for `ticker` (`{ source: 'stocks-embed', ticker, go: 'chart',
 * from }`, owner 2026-12-08: "when fully down i want you to switch and start over to our Chart tab"), or null: another
 * origin than `allowed`, another kind of message, another ticker, or an unknown `from`. A state message is never a go,
 * and an old Stocks build never sends one. The caller also checks that it came from its own frame (event.source)
 */
export function readEmbedGo(data: unknown, origin: string, ticker: string, allowed: string): EmbedGoFrom | null {
  if (origin !== allowed || !data || typeof data !== 'object') return null;
  const m = data as { source?: unknown; ticker?: unknown; go?: unknown; from?: unknown };
  if (m.source !== EMBED_SOURCE || m.go !== 'chart' || typeof m.ticker !== 'string' || m.ticker.toUpperCase() !== ticker.toUpperCase()) return null;
  return GO_FROM.find((f) => f === m.from) ?? null;
}

/** where a frame is: its state and whether it has said anything yet (a frame that has spoken is never given up on) */
interface FrameLoad { state: FrameState; heard: boolean }
type FrameEvent = { kind: 'message'; state: FrameState } | { kind: 'fallback' } | { kind: 'reset' };
export const FRAME_START: FrameLoad = { state: 'loading', heard: false };

/** the next look: a message sets it, the fallback after the frame's load ends the spinner of a silent frame, a new page starts over */
export function nextFrameLoad(now: FrameLoad, e: FrameEvent): FrameLoad {
  if (e.kind === 'reset') return FRAME_START;
  if (e.kind === 'message') return { state: e.state, heard: true };
  return !now.heard && now.state === 'loading' ? { state: 'ready', heard: false } : now;
}

/**
 * what the overlay draws: nothing once ready, a plain note for no data or a failure, and while loading the spinner alone
 * (owner 2026-12-09 on the charts: "can u leave only spinners and then everything is ready - fade in each part"): its
 * words stay for a screen reader only (`words` false: visually hidden, still in the status)
 */
export function frameLoadingLook(state: FrameState): { shown: boolean; spinner: boolean; words: boolean } {
  return { shown: state !== 'ready', spinner: state === 'loading', words: state === 'empty' || state === 'error' };
}

/**
 * Whether the main area waits for the first sheet read: the read runs, there is nothing to draw yet, and the page is not
 * the notifications map (that one shows with or without data). A transient wait, so a spinner and a line, not an empty-state card
 */
export const firstReadWaits = (busy: boolean, have: boolean, kind: string): boolean => busy && !have && kind !== 'notices';

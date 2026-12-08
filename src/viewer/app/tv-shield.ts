/// <reference lib="esnext" />
// A see-through shield over each TradingView chart of the Fundamentals window (owner 2026-12-08: "with щит"): TradingView
// zooms on every wheel over its chart, so a plain wheel over the charts never reached the page under them. While the
// shield is up, a wheel down over a chart goes down to the page like the rail (app/fund-deck.ts), a wheel up does nothing;
// a click on the chart takes the shield away from that chart, and the wheel zooms it as before. The shield comes back
// when the pointer shows up outside that chart, on Esc, and when the window turns to the other view. Only for a mouse or
// a trackpad: a touch screen has no wheel to take. A switch in the window's head turns the shield off for good (owner 2026-12-08:
// "its good to have a toggle on/off for that cklick scroll in tradingview functionality", prefs.tvShield)

/** whether the shield stands over a chart: switched on and not taken down by a click on that chart */
export const shieldUp = (on: boolean, armed: boolean): boolean => on && armed;

/** what a wheel over a chart does: down to the page, nothing (the shield eats it), or on to TradingView (shield down) */
export type ShieldWheel = 'page' | 'stop' | 'pass';

export function shieldWheel(armed: boolean, deltaY: number): ShieldWheel {
  if (!armed) return 'pass';
  return deltaY > 0 ? 'page' : 'stop';
}

/**
 * whether the shield of a chart in `rect` goes up again for a pointer seen at x, y in this page: only outside the chart
 * (TradingView's frame keeps the pointer's moves while it is over it, so a move seen here is over our own things: the
 * chart's ⤢ inside its box keeps the shield down)
 */
export function shieldRearm(rect: { left: number; top: number; right: number; bottom: number }, x: number, y: number): boolean {
  return x < rect.left || x > rect.right || y < rect.top || y > rect.bottom;
}

/// <reference lib="esnext" />
// A link that says what it does in a tooltip (ui/TipLink.tsx, and the ⓘ of a column, ui/ColumnHelp.tsx; owner 2026-12-03: "it can be tooltip when we hover on link
// or click first time on mobile / tablet... (1st click show tooltip and second click should open link)")

/** a touch screen: no pointer rests on anything there, so a tap has to show what a mouse reads by resting */
export const NO_HOVER_QUERY = '(hover: none)';
export const noHover = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.(NO_HOVER_QUERY).matches;

/** whether a click follows the link: with a mouse always (its tooltip showed on hover), on a touch screen only once the tooltip is shown */
export const tapOpens = (touch: boolean, shown: boolean): boolean => !touch || shown;

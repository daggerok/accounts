/// <reference lib="esnext" />
// A link that says what it does in a tooltip (ui/TipLink.tsx; owner 2026-12-03: "it can be tooltip when we hover on link
// or click first time on mobile / tablet... (1st click show tooltip and second click should open link)")

/** whether a click follows the link: with a mouse always (its tooltip showed on hover), on a touch screen only once the tooltip is shown */
export const tapOpens = (touch: boolean, shown: boolean): boolean => !touch || shown;

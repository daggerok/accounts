/// <reference lib="esnext" />
// Membership of an unknown value in a list of known words (review TS7): one place for the cast every saved choice,
// route and alias check used to spell out by hand as `(LIST as readonly unknown[]).indexOf(x) >= 0 ? (x as T) : fallback`

/** whether `v` is one of the words of `list` (strict equality, so '1' is not 1) */
export function isOneOf<T extends string>(list: readonly T[], v: unknown): v is T {
  return list.indexOf(v as T) >= 0;
}

/** `v` when it is one of the words of `list`, else `fallback` */
export function oneOf<T extends string>(list: readonly T[], v: unknown, fallback: T): T {
  return isOneOf(list, v) ? v : fallback;
}

/// <reference lib="esnext" />
// The Allocation card holds one tab per cut (Sector, Security type, Tax treatment): the saved tab if it is still there,
// else the first one (owner 2026-12-21: one Allocation plate instead of three)

/** the saved tab of a card when the card still has it, else the first tab */
export function pickTab<T extends string>(keys: readonly T[], saved: string | undefined): T {
  return keys.find((k) => k === saved) ?? keys[0]!;
}

/** the saved tabs of every card as stored: only text values of text keys survive */
export function asAllocTabs(v: unknown): Record<string, string> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string'));
}

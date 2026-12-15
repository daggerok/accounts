/// <reference lib="esnext" />
// The sections of the columns window fold (owner 2026-12-12): the saved choice is the list of FOLDED group names
// (prefs.columnGroupsClosed), so a new group starts open. While the filter has text every group shown holds a match and
// is open, whatever was saved, until a click folds it for this search only (a temporary override, reset when the text
// changes); the saved list is touched by neither typing nor a click made during a search

/** a click on a group's name: the group is folded if it was open, open if it was folded */
export const toggleGroup = (closed: readonly string[], name: string): string[] =>
  closed.indexOf(name) >= 0 ? closed.filter((g) => g !== name) : closed.concat(name);

/** the temporary choices of one search (in memory only): group name -> open; empty when the filter text changes */
export type SearchOverride = Readonly<Record<string, boolean>>;

/** is the group open: while the filter has text, as the search click left it (open without a click), else unless it was folded */
export const groupOpen = (closed: readonly string[], name: string, filter: string, override: SearchOverride = {}): boolean =>
  filter.trim() !== '' ? override[name] ?? true : closed.indexOf(name) < 0;

/** a click on a group's name: during a search it flips the temporary choice and leaves the saved list alone, else it flips the saved one */
export function clickGroup(closed: readonly string[], override: SearchOverride, name: string, filter: string): { closed: string[]; override: SearchOverride } {
  if (filter.trim() === '') return { closed: toggleGroup(closed, name), override };
  return { closed: closed.slice(), override: { ...override, [name]: !groupOpen(closed, name, filter, override) } };
}

/**
 * The columns window shows the groups in several lists of about the same height (owner 2026-12-14: 4 lists and the
 * Selected columns box on a wide screen). `sizes`: the number of columns of each group in their order; a group stays whole
 * in one list and the order is kept, so the lists read left to right. A group weighs its columns plus its head row (as
 * drawn open). The cut with the smallest sum of squared list heights wins (the most even one), the earlier cut when two
 * tie. Returns the number of groups of each of the `lists` lists; with fewer groups than lists the last lists are empty
 */
export function splitGroups(sizes: readonly number[], lists: number): number[] {
  const g = sizes.length;
  const n = Math.max(1, Math.floor(lists));
  const pre = [0];
  sizes.forEach((s, i) => pre.push(pre[i]! + s + 1));
  const sq = (i: number, j: number) => (pre[j]! - pre[i]!) ** 2;
  // best[k][j]: the least sum of squares of the first j groups in k lists, each list with at least one group
  const best: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(g + 1).fill(Infinity));
  const from: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(g + 1).fill(0));
  best[0]![0] = 0;
  for (let k = 1; k <= Math.min(n, g); k++) {
    for (let j = k; j <= g; j++) {
      for (let i = k - 1; i < j; i++) {
        const v = best[k - 1]![i]! + sq(i, j);
        if (v < best[k]![j]!) { best[k]![j] = v; from[k]![j] = i; }
      }
    }
  }
  const used = Math.min(n, g);
  const counts: number[] = [];
  for (let k = used, j = g; k >= 1; k--) { const i = from[k]![j]!; counts.unshift(j - i); j = i; }
  while (counts.length < n) counts.push(0);
  return counts;
}

/**
 * The lists of group names (owner 2026-12-15): the FIRST list holds all the Fidelity groups (`ours` false), in their order,
 * and scrolls when they are many; the app's own groups ("Our ...", `ours` true) go whole into the other lists, split
 * by rows as splitGroups does. With no Fidelity group the own ones use every list; with one list all the groups share it
 */
export function arrangeGroups(groups: readonly { name: string; size: number; ours: boolean }[], lists: number): string[][] {
  const n = Math.max(1, Math.floor(lists));
  const fid = groups.filter((g) => !g.ours);
  const own = groups.filter((g) => g.ours);
  const out: string[][] = [];
  if (fid.length && n > 1) out.push(fid.map((g) => g.name));
  const rest = n - out.length;
  const pool = rest === n ? groups : own;
  const counts = splitGroups(pool.map((g) => g.size), rest);
  let at = 0;
  counts.forEach((c) => { out.push(pool.slice(at, at + c).map((g) => g.name)); at += c; });
  return out;
}

/** how many lists of groups the window has: 4 from 1280 px wide (5 columns with Selected columns), 3 from 1024, 2 from 768, else they stack (the count only matters from 768) */
export const listCount = (width: number): number => (width >= 1280 ? 4 : width >= 1024 ? 3 : 2);

/**
 * Which of the lists the filter is for stay on screen (owner 2026-12-12): with an empty filter all of them; while it has
 * text only the lists that hold a match, the others give their room to the rest. `matches`: the number of found columns of
 * each list. `none`: no list has one, the window then says so instead of showing empty boxes
 */
export function listsShown(filter: string, matches: readonly number[]): { show: boolean[]; none: boolean } {
  if (filter.trim() === '') return { show: matches.map(() => true), none: false };
  const show = matches.map((n) => n > 0);
  return { show, none: !show.some(Boolean) };
}

const RU_OLD: Readonly<Record<string, string>> = {
  'Наши столбцы: DRIP': 'Наши DRIP',
  'Наши столбцы: диапазоны': 'Наши диапазоны',
  'Наши столбцы: уровни свечей': 'Наши уровни свечей',
  'Наши столбцы: сигналы': 'Наши сигналы',
  'Наши столбцы: итоговый доход': 'Наш итоговый доход',
  'Наши колонки: Критерии компаундера': 'Наши критерии компаундера',
  'Наши колонки: Показатели компаундера': 'Наши показатели компаундера',
  'Наши колонки: Оценка компаундера': 'Наша оценка компаундера',
  'Наши колонки: Критерии покупки': 'Наши критерии покупки',
};

/**
 * The saved folded names from before PR 719 ("Our columns: X", in Russian "Наши столбцы: X") become the current names
 * ("Our X", "Наши X"), so a group folded before stays folded. Other names stay as they are, the order is kept, a repeat of
 * a name is dropped; running it again changes nothing
 */
export function migrateGroupNames(closed: readonly string[]): string[] {
  const out: string[] = [];
  for (const name of closed) {
    const m = /^Our columns: (.+)$/.exec(name);
    const next = m ? `Our ${m[1]}` : RU_OLD[name] ?? name;
    if (out.indexOf(next) < 0) out.push(next);
  }
  return out;
}

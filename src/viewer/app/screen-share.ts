/// <reference lib="esnext" />
import { decodeTreeText, encodeTreeText, serializeTree, type FilterGroupNode, type FilterNode } from '../../shared/filter-tree';
import { asDef, cleanName, type ScreenDef } from './screens';

// Sharing a screen (plan composable-screener, step 5): a link (#positions?s=<code>), a JSON text on the clipboard or a JSON file.
// Only the rules, their numbers, the column keys and the filter texts the owner typed travel; never a row of data

export interface SharedScreen { name: string; def: ScreenDef }
export const SHARE_PARAM = 's';
/** the most characters of JSON that are read; more is not a screen */
export const SHARE_MAX = 20000;
const FALLBACK_NAME = 'Shared';

/** the tree with every id n0, n1, ... in reading order, so nothing of the sender's ids is taken over */
export function renumberTree(root: FilterGroupNode): FilterGroupNode {
  let n = 0;
  const walk = (node: FilterNode): FilterNode => {
    const id = `n${n++}`;
    return node.kind === 'group' ? { ...node, id, children: node.children.map(walk) } : { ...node, id };
  };
  return walk(root) as FilterGroupNode;
}

/** the text of a shared screen: {"version":1,"name":...,"tree":...,"sort":...,"show":[...]} */
export function shareJson(s: SharedScreen, pretty = false): string {
  const out = { version: 1, name: s.name, tree: JSON.parse(serializeTree(s.def.tree)) as unknown, sort: s.def.sort, show: s.def.show };
  return pretty ? JSON.stringify(out, null, 2) : JSON.stringify(out);
}

/** a text read back: null when it is no screen (too long, no JSON, no valid tree or sort) */
export function parseShare(text: string): SharedScreen | null {
  if (typeof text !== 'string' || text.length > SHARE_MAX) return null;
  let v: unknown;
  try { v = JSON.parse(text); } catch { return null; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as { version?: unknown; name?: unknown; tree?: unknown; sort?: unknown; show?: unknown };
  if (o.version !== 1) return null;
  const def = asDef({ tree: o.tree, sort: o.sort, show: o.show });
  if (!def) return null;
  const name = typeof o.name === 'string' ? cleanName(o.name) : '';
  return { name: name || FALLBACK_NAME, def: { ...def, tree: renumberTree(def.tree) } };
}

/** a kept value (prefs) cleaned the same way */
export function asShared(v: unknown): SharedScreen | null {
  const o = v as { name?: unknown; def?: unknown } | null;
  if (!o || typeof o !== 'object' || typeof o.name !== 'string') return null;
  const def = asDef(o.def);
  return def ? parseShare(shareJson({ name: o.name, def })) : null;
}

/** the link of a screen; base is location.origin + location.pathname */
export const shareUrl = (s: SharedScreen, base: string): string => `${base}#positions?${SHARE_PARAM}=${encodeTreeText(shareJson(s))}`;

/** the screen an address carries, else null */
export function sharedFromHash(hash: string): SharedScreen | null {
  const at = hash.indexOf('?');
  if (at < 0) return null;
  const code = new URLSearchParams(hash.slice(at + 1)).get(SHARE_PARAM);
  const text = code === null ? null : decodeTreeText(code);
  return text === null ? null : parseShare(text);
}

/** the screen the page was opened with, read once when this module loads, before the router writes a plain address over it */
export const SHARED_AT_LOAD: SharedScreen | null = typeof location === 'undefined' ? null : sharedFromHash(location.hash);

/** the file name of an exported screen: screen-<name of a-z0-9 and dashes>.json */
export const shareFileName = (name: string): string => `screen-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'shared'}.json`;

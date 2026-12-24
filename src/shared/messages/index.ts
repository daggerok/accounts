/// <reference lib="esnext" />
// Messages that are made as finished English lines and travel as such: the panel lines of the script, its audit, the
// reasons of a failed read, the errors of Google Sheets and of a filter. They are stored, logged and matched in English
// (shared/action-log.ts, shared/notice-words.ts), so only what a person reads is turned into the language of the app,
// at the moment it is drawn: on the script's panel and in the viewer alike. A line is looked up whole, then by its
// template ("{n} rows"), then part by part, and a part nobody knows stays as it came: a site's own words, a name, a
// tab. Every line the code can make has its Russian one: messages.test.ts reads them from the source

/**
 * English line or template -> its Russian one; {n}, {n1} stand for a number, {ids} for a list of names without spaces,
 * {years} for years, {site} for a site, {tab} for one word, any other {name} for any text
 */
export type Messages = Readonly<Record<string, string>>;

interface Template { names: string[]; find: RegExp; ru: string }
const compiled = new WeakMap<Messages, Template[]>();
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** the templates of a dictionary, the one with the most words of its own first */
function templates(dict: Messages): Template[] {
  const had = compiled.get(dict);
  if (had) return had;
  const own = (k: string): number => k.replace(/\{\w+\}/g, '').length;
  const out = Object.keys(dict).filter((k) => /\{\w+\}/.test(k)).sort((a, b) => own(b) - own(a)).map((k): Template => {
    const names: string[] = [];
    const find = k.split(/(\{\w+\})/).map((part) => {
      const name = /^\{(\w+)\}$/.exec(part)?.[1];
      if (!name) return escape(part);
      names.push(name);
      return /^n\d?$/.test(name) ? '(-?\\d[\\d.,]*)' : name === 'ids' ? '([\\w.]+(?:, [\\w.]+)*)' : name === 'years' ? '(\\d{4}(?:, \\d{4})*)' : name === 'site' ? '(mykplan[\\w.]*|[A-Z0-9][\\w ]*)' : name === 'tab' ? '(\\S+)' : '([^]*?)';
    }).join('');
    return { names, find: new RegExp(`^${find}$`), ru: dict[k]! };
  });
  compiled.set(dict, out);
  return out;
}

/** values that are the owner's or the site's own text: never looked up as a message */
const RAW = /^(text|tab|tail|user|symbol|kind|columns|name|ids|url)$/;
const SPLITS = ['\n', ' · '];

/** an English message in the language of `dict` */
export function sayMessage(line: string, dict: Messages): string {
  const had = Object.prototype.hasOwnProperty.call(dict, line) ? dict[line] : undefined;
  if (had !== undefined) return had;
  if (!/[A-Za-z]{2}/.test(line)) return line;
  // the marks of a panel line: "!" red, "~" orange (userscript/badge.ts)
  if (/^[!~]/.test(line)) return line[0] + sayMessage(line.slice(1), dict);
  const apart = (by: string): string => line.split(by).map((part) => sayMessage(part, dict)).join(by);
  for (const by of SPLITS) if (line.includes(by)) return apart(by);
  for (const { names, find, ru } of templates(dict)) {
    const m = find.exec(line);
    if (m) return names.reduce((out, name, i) => out.split(`{${name}}`).join(RAW.test(name) ? m[i + 1]! : sayMessage(m[i + 1]!, dict)), ru);
  }
  const tail = /^([^]*?)( ?)\(([^()]+)\)$/.exec(line);
  const aside = tail ? sayMessage(tail[3]!, dict) : '';
  if (tail && aside !== tail[3]) return `${sayMessage(tail[1]!, dict)}${tail[2]}(${aside})`;
  if (line.includes('; ')) return apart('; ');
  const colon = line.indexOf(': ');
  if (colon > 0) return `${sayMessage(line.slice(0, colon), dict)}: ${sayMessage(line.slice(colon + 2), dict)}`;
  if (line.includes(', ')) return apart(', ');
  return line;
}

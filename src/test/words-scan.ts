/// <reference types="node" />
/// <reference lib="esnext" />
// Reads the source as a tree (swc, the parser Parcel itself uses) and tells where the words of the page would not follow
// the language: ui/i18n-source.test.ts keeps every list empty
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseSync } from '@swc/core';

type Node = { type?: string; span?: { start: number }; [k: string]: unknown };
type File = {
  path: string;
  /** the line of a node */
  line: (n: Node) => number;
  body: Node[];
  /** local name -> where it comes from */
  imports: Map<string, { file: string; name: string }>;
  /** exported name -> the local one, or the one of another file */
  exports: Map<string, { file: string; name: string }>;
  stars: string[];
  /** names that hold a function, and top-level names of any value: what their code refers to */
  uses: Map<string, Set<string>>;
};

const isNode = (v: unknown): v is Node => !!v && typeof v === 'object';
const kids = (n: Node): Node[] => Object.keys(n).filter((k) => k !== 'span').flatMap((k) => (Array.isArray(n[k]) ? n[k] as unknown[] : [n[k]])).filter(isNode);
const isType = (n: Node): boolean => /^Ts/.test(n.type ?? '') && !/^Ts(As|NonNull|Satisfies|Const)/.test(n.type ?? '');
const isFn = (n: Node | null | undefined): boolean => /^(ArrowFunctionExpression|FunctionExpression|FunctionDeclaration|ClassMethod|MethodProperty|GetterProperty)$/.test(n?.type ?? '');
const str = (n: unknown): string => (isNode(n) && typeof n.value === 'string' ? n.value : '');

/** every node under `n`, types left out; `into` false stops at a node */
function visit(n: Node, fn: (n: Node) => boolean | void): void {
  if (isType(n)) return;
  if (n.type && fn(n) === false) return;
  kids(n).forEach((k) => visit(k, fn));
}

/** the names an expression refers to: not object keys, not properties after a dot */
function names(root: Node): Set<string> {
  const out = new Set<string>();
  const walk = (n: Node): void => {
    if (isType(n)) return;
    if (n.type === 'Identifier') { out.add(str(n)); return; }
    if (n.type === 'MemberExpression') { walk(n.object as Node); if ((n.property as Node).type === 'Computed') walk(n.property as Node); return; }
    if (n.type === 'KeyValueProperty') { if ((n.key as Node).type === 'Computed') walk(n.key as Node); walk(n.value as Node); return; }
    if (n.type === 'JSXAttribute') { if (isNode(n.value)) walk(n.value); return; }
    kids(n).forEach(walk);
  };
  walk(root);
  return out;
}

const sources = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? sources(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});
const resolve = (from: string, spec: string): string => {
  if (!spec.startsWith('.')) return spec;
  const p = join(dirname(from), spec);
  return [p, `${p}.ts`, `${p}.tsx`, join(p, 'index.ts'), join(p, 'index.tsx')].find((x) => existsSync(x) && statSync(x).isFile()) ?? p;
};

function read(path: string): File {
  // the first statement is ours, so its place is the start of the file whatever swc counts from
  const text = `;${readFileSync(path, 'utf8')}`;
  const bytes = Buffer.from(text);
  const body = parseSync(text, { syntax: 'typescript', tsx: path.endsWith('x'), target: 'esnext' }).body as unknown as Node[];
  const base = body[0]!.span!.start;
  const f: File = { path, body, imports: new Map(), exports: new Map(), stars: [], uses: new Map(), line: (n) => bytes.subarray(0, (n.span?.start ?? base) - base).toString().split('\n').length };
  const use = (name: string, n: Node): void => { const had = f.uses.get(name) ?? new Set<string>(); names(n).forEach((x) => { if (x !== name) had.add(x); }); f.uses.set(name, had); };
  const declared = (n: Node, exported: boolean, top: boolean): void => {
    if (n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') { const name = str(n.identifier); use(name, n); if (exported) f.exports.set(name, { file: path, name }); }
    if (n.type === 'VariableDeclaration') (n.declarations as Node[]).forEach((d) => {
      const name = str(d.id);
      // a value of a hook of ours counts too: useSymbolTax gives a function that makes words
      const hook = isNode(d.init) && d.init.type === 'CallExpression' && /^use[A-Z]/.test(str(d.init.callee));
      if (!isNode(d.init) || !(top || hook || isFn(d.init))) return;
      if (name) { use(name, hook ? (d.init as Node).callee as Node : d.init); if (exported) f.exports.set(name, { file: path, name }); }
    });
  };
  body.forEach((n) => {
    if (n.type === 'ImportDeclaration' && !n.typeOnly) (n.specifiers as Node[]).forEach((s) => {
      const local = str(s.local);
      f.imports.set(local, { file: resolve(path, str(n.source)), name: s.type === 'ImportSpecifier' ? str(s.imported) || local : s.type === 'ImportDefaultSpecifier' ? 'default' : '*' });
    });
    else if (n.type === 'ExportAllDeclaration') f.stars.push(resolve(path, str(n.source)));
    else if (n.type === 'ExportNamedDeclaration') (n.specifiers as Node[]).forEach((s) => {
      const name = str(s.orig);
      f.exports.set(str(s.exported) || name, { file: isNode(n.source) ? resolve(path, str(n.source)) : path, name });
    });
    else if (n.type === 'ExportDeclaration') declared(n.declaration as Node, true, true);
    else declared(n, false, true);
  });
  body.forEach((n) => visit(n, (x) => declared(x, false, false)));
  return f;
}

export type WordsScan = {
  /** React.memo itself: the component keeps the words of the old language */
  bareMemo: string[];
  /** useMemo, useState or useRef that builds words once and keeps them */
  keptWords: string[];
  /** t() called while a file loads: its words never change */
  frozen: string[];
  /** a text or a tooltip written into the page without t() */
  untranslated: string[];
};

const SHOWN_ATTRS = /^(title|aria-label|aria-description|aria-valuetext|aria-roledescription|placeholder|alt|label|hint|tip|text|note|head|heading|empty|caption|sub|subtitle|unit|legend)$/;
const WORD = /[A-Za-z]{2,}/;

/** `allowed`: texts that are the same in every language (names, tickers, units) */
export function scanWords(root: string, allowed: (text: string) => boolean): WordsScan {
  const all = new Map(sources(root).map((p) => [p, read(p)] as const));
  const i18n = join(root, 'viewer', 'app', 'i18n', 'index.ts');
  const word = new Set<string>([`${i18n}#t`, `${i18n}#withLang`]);
  const origin = (file: string, name: string, seen = new Set<string>()): string => {
    const f = all.get(file);
    const id = `${file}#${name}`;
    if (!f || seen.has(id)) return id;
    seen.add(id);
    const e = f.exports.get(name);
    if (e) return e.file === file ? local(f, e.name, seen) : origin(e.file, e.name, seen);
    for (const s of f.stars) { const o = origin(s, name, seen); if (all.get(o.slice(0, o.indexOf('#')))?.uses.has(o.slice(o.indexOf('#') + 1))) return o; }
    return id;
  };
  const local = (f: File, name: string, seen?: Set<string>): string => { const i = f.imports.get(name); return i ? origin(i.file, i.name, seen) : `${f.path}#${name}`; };
  const speaks = (f: File, used: Iterable<string>): boolean => Array.from(used).some((n) => word.has(local(f, n)));
  for (let grew = true; grew;) {
    grew = false;
    all.forEach((f) => f.uses.forEach((used, name) => { const id = `${f.path}#${name}`; if (!word.has(id) && f.path !== i18n && speaks(f, used)) { word.add(id); grew = true; } }));
  }
  const out: WordsScan = { bareMemo: [], keptWords: [], frozen: [], untranslated: [] };
  all.forEach((f) => {
    if (!f.path.startsWith(join(root, 'viewer')) || f.path.startsWith(dirname(i18n))) return;
    const at = (n: Node, what: string) => `${f.path.slice(root.length + 1)}:${f.line(n)} ${what}`;
    const from = (n: string, name: string) => f.imports.get(n)?.file === 'react' && f.imports.get(n)?.name === name;
    f.body.forEach((top) => visit(top, (n) => {
      if (n.type === 'CallExpression') {
        const callee = str(n.callee);
        const arg = (n.arguments as Node[])[0]?.expression as Node | undefined;
        if (from(callee, 'memo') && !f.path.endsWith('memoWords.ts')) out.bareMemo.push(at(n, 'memo'));
        const kept = ['useMemo', 'useState', 'useRef'].find((h) => from(callee, h));
        if (kept && arg && speaks(f, names(arg)) && !f.path.endsWith('memoWords.ts')) out.keptWords.push(at(n, kept));
      }
      const raw = (x: Node, text: string) => { const s = text.replace(/\s+/g, ' ').trim(); if (WORD.test(s) && !allowed(s)) out.untranslated.push(at(x, s)); };
      const shown = (v: Node): void => {
        if (v.type === 'StringLiteral') raw(v, str(v));
        else if (v.type === 'TemplateLiteral') { (v.quasis as Node[]).forEach((q) => raw(v, String(isNode(q.cooked) ? str(q.cooked) : q.cooked ?? ''))); (v.expressions as Node[]).forEach(shown); }
        else if (v.type === 'ConditionalExpression') { shown(v.consequent as Node); shown(v.alternate as Node); }
        else if (v.type === 'BinaryExpression' && /^(\+|&&|\|\||\?\?)$/.test(String(v.operator))) { if (v.operator !== '&&') shown(v.left as Node); shown(v.right as Node); }
        else if (v.type === 'ParenthesisExpression' || v.type === 'JSXExpressionContainer') shown(v.expression as Node);
      };
      if (n.type === 'JSXText') raw(n, str(n));
      if (n.type === 'JSXAttribute' && SHOWN_ATTRS.test(str(n.name)) && isNode(n.value)) shown(n.value);
      if (n.type === 'JSXElement' || n.type === 'JSXFragment') (n.children as Node[]).filter((c) => c.type === 'JSXExpressionContainer').forEach(shown);
      if (n.type === 'KeyValueProperty' && SHOWN_ATTRS.test(str(n.key))) shown(n.value as Node);
    }));
    f.body.forEach((top) => visit(top, (n) => {
      if (isFn(n) || n.type === 'ClassDeclaration') return false;
      if (n.type === 'CallExpression' && str(n.callee) && word.has(local(f, str(n.callee))) && local(f, str(n.callee)) === `${i18n}#t`) out.frozen.push(at(n, 't()'));
      return true;
    }));
  });
  return out;
}

/** every English line a file can make: its texts of two words and more, the branches of a template spelled out, 7 for a value (nothing for one glued to a word: a part added at times) */
export function messagesIn(path: string): string[] {
  const out = new Set<string>();
  const glue = (a: string, b: string): string => (b === '7' && /[A-Za-z0-9…]$/.test(a) ? a : a + b);
  const forms = (n: Node): string[] => {
    if (n.type === 'StringLiteral') return [str(n)];
    if (n.type === 'ParenthesisExpression') return forms(n.expression as Node);
    if (n.type === 'ConditionalExpression') return forms(n.consequent as Node).concat(forms(n.alternate as Node));
    if (n.type === 'BinaryExpression' && n.operator === '+') return forms(n.left as Node).flatMap((a) => forms(n.right as Node).map((b) => glue(a, b))).slice(0, 64);
    if (n.type !== 'TemplateLiteral') return ['7'];
    const parts = (n.quasis as Node[]).map((q) => String(isNode(q.cooked) ? str(q.cooked) : q.cooked ?? ''));
    return (n.expressions as Node[]).reduce<string[]>((all, e, i) => all.flatMap((a) => forms(e).map((f) => glue(a, f) + parts[i + 1]!)).slice(0, 64), [parts[0]!]);
  };
  const walk = (n: Node): void => {
    if (isType(n) || n.type === 'ImportDeclaration') return;
    if (n.type === 'KeyValueProperty' && /^(what|source|usedIn|id)$/.test(str(n.key))) return;
    if (n.type === 'StringLiteral' || n.type === 'TemplateLiteral' || (n.type === 'BinaryExpression' && n.operator === '+')) {
      forms(n).filter((s) => /[a-z]{2,} \S|\S [a-z]{2,}/.test(s)).forEach((s) => out.add(s));
      if (n.type !== 'BinaryExpression') { ((n.expressions as Node[] | undefined) ?? []).filter((e) => !/^(StringLiteral|TemplateLiteral|ConditionalExpression)$/.test(e.type ?? '')).forEach(walk); return; }
      if (forms(n).some((s) => /[a-z]{2,}/.test(s))) return;
    }
    kids(n).forEach(walk);
  };
  read(path).body.forEach(walk);
  return Array.from(out);
}

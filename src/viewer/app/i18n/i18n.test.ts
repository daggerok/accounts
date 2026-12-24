/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { beforeAll, expect, test } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { lang, loadRu, ruPlural, setLang, t, tMessage, withLang } from '.';
import { THEME_MODES, themeTitle } from '../../../shared/theme';
import { FUNDS } from '../adp-fund';
import { RU } from './ru';

beforeAll(() => loadRu()); // the Russian lines are a chunk of their own (review PERF1)

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  if (p === __dirname) return []; // this folder explains t() in comments
  return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : [];
});
const SRC = join(__dirname, '..', '..');
// t('...'), t("...") and t(`...`) with a plain literal as the first argument
const KEYS = /\bt\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
const unescape = (s: string) => s.replace(/\\(['"`\\])/g, '$1');

test('every t() text in src has a Russian line, and no key is built at run time', () => {
  const missing: string[] = [];
  const dynamic: string[] = [];
  files(SRC).forEach((f) => {
    const src = readFileSync(f, 'utf8');
    let m: RegExpExecArray | null;
    KEYS.lastIndex = 0;
    while ((m = KEYS.exec(src))) {
      const key = unescape(m[2]!);
      if (m[1] === '`' && key.includes('${')) { dynamic.push(`${f}: ${key}`); continue; }
      if (!(key in RU)) missing.push(`${f.slice(SRC.length + 1)}: ${key}`);
    }
  });
  expect(dynamic).toEqual([]);
  expect(missing).toEqual([]);
});

test('placeholders are filled in both languages; a missing Russian line falls back to English', () => {
  RU['Beat {cmp} in {n}'] = 'Лучше {cmp} в {n}';
  // withLang does not switch the page store, so a component of another test file still mounted cannot be woken
  expect(withLang('en', () => t('Beat {cmp} in {n}', { cmp: 'SPY', n: 3 }))).toBe('Beat SPY in 3');
  expect(withLang('ru', () => t('Beat {cmp} in {n}', { cmp: 'SPY', n: 3 }))).toBe('Лучше SPY в 3');
  expect(withLang('ru', () => t('no such line'))).toBe('no such line');
  delete RU['Beat {cmp} in {n}'];
});

test('Russian plural forms: 1 выплата, 2 выплаты, 5 выплат', () => {
  expect([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111, 0].map(ruPlural)).toEqual([0, 1, 1, 2, 2, 2, 2, 0, 1, 2, 0, 2, 2]);
  const ru = (n: number) => withLang('ru', () => t('{n} payouts', { n }));
  expect(ru(1)).toBe('1 выплата');
  expect(ru(2)).toBe('2 выплаты');
  expect(ru(5)).toBe('5 выплат');
  expect(withLang('en', () => t('{n} payouts', { n: 3 }))).toBe('3 payouts');
});

test('the theme button titles of shared/theme have Russian lines', () => {
  const titles = THEME_MODES.flatMap((m) => [themeTitle(m, true), themeTitle(m, false)]);
  expect(titles.filter((s) => !(s in RU))).toEqual([]);
});

test('Russian lines keep the placeholders of their English text', () => {
  // a placeholder may repeat in the plural forms of a line, so each counts once
  const ph = (s: string) => Array.from(new Set(s.match(/\{\w+\}/g) ?? [])).sort().join(',');
  const wrong = Object.keys(RU).filter((k) => ph(k) !== ph(RU[k]!));
  expect(wrong).toEqual([]);
});

// The Russian lines speak to the owner as «ты» (Нажми, ты входишь сам, Твои взносы), never «вы» (owner 2026-12-05: the
// Guide and the newer lines already did, about 30 older ones still said Нажмите, вы входите сами, Ваши взносы). A
// pronoun of «вы» or a plural imperative (-ите, -йте, -итесь, -йтесь) fails; nouns that end so are allowed by name
const NOT_IMPERATIVE = new Set(['сайте']);
const vyForms = (s: string): string[] => {
  const pronouns: string[] = s.match(/(?<![А-Яа-яЁё])(вы|вас|вам|вами|ваш[а-яё]*)(?![А-Яа-яЁё])/gi) ?? [];
  const verbs = (s.match(/(?<![А-Яа-яЁё])[А-Яа-яЁё]+(ите|йте|итесь|йтесь)(?![А-Яа-яЁё])/g) ?? []).filter((w) => !NOT_IMPERATIVE.has(w.toLowerCase()));
  return pronouns.concat(verbs);
};

test('the check of «вы» forms catches them and lets ordinary words pass', () => {
  expect(vyForms('Нажмите, чтобы открыть')).toEqual(['Нажмите']);
  expect(vyForms('не сохранён: вы входите сами')).toEqual(['вы', 'входите']);
  expect(vyForms('Ваши взносы Roth; ваша зарплата')).toEqual(['Ваши', 'ваша']);
  expect(vyForms('Войдитесь')).toEqual(['Войдитесь']);
  expect(vyForms('Нажми, ты входишь сам, Твои взносы на счёте, на сайте, вычете, выплаты, вывод')).toEqual([]);
});

test('every Russian line speaks as «ты», never «вы»', () => {
  const wrong = Object.keys(RU).map((k) => [k, vyForms(RU[k]!)] as const).filter(([, forms]) => forms.length).map(([k, forms]) => `${forms.join(', ')}: ${k}`);
  expect(wrong).toEqual([]);
});

test('setLang switches to Russian only once its lines are loaded, so no English line shows in a Russian page', async () => {
  const switching = setLang('ru');
  await switching;
  expect(lang.get()).toBe('ru');
  expect(t('{n} payouts', { n: 2 })).toBe('2 выплаты');
  await setLang('en');
  expect(t('{n} payouts', { n: 2 })).toBe('2 payouts');
});

test('the known facts of a 401k fund have Russian lines', () => {
  expect(FUNDS.flatMap((f) => [f.kind].concat(f.docs.map((d) => d.label))).filter((s) => !(s in RU))).toEqual([]);
});

test('the reason of a failure is said in the language of the page too', () => {
  expect(withLang('ru', () => t('Last error: {error}', { error: 'could not read the sheet: Failed to fetch' }))).toBe('Последняя ошибка: не удалось прочитать таблицу: запрос не прошёл (нет сети или сайт не ответил)');
  expect(withLang('ru', () => tMessage('mykplan session ended'))).toBe('сеанс mykplan закончился');
  expect(withLang('en', () => t('Last error: {error}', { error: 'nothing new' }))).toBe('Last error: nothing new');
});

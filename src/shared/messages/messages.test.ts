/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { messagesIn } from '../../test/words-scan';
import { ALL_COL_TYPES, compileFilter } from '../filter-engine';
import { sayMessage } from '.';
import { MESSAGES_RU, PANEL_RU } from './ru';

const ru = (line: string): string => sayMessage(line, { ...MESSAGES_RU, ...PANEL_RU });

test('a panel line is said whole, by its template and part by part; the marks and the unknown parts stay', () => {
  expect(ru('nothing new')).toBe('ничего нового');
  expect(ru('read: 2 accounts, 10 positions · 10:02 AM · watching')).toBe('прочитано: счетов: 2, позиций: 10 · 10:02 AM · слежу');
  expect(ru('!transactions: 1,200 rows, 3 new, 1 accounts failed · 10:02\n...1111: HTTP 503')).toBe('!операции: строк: 1,200, новых: 3, счетов с ошибкой: 1 · 10:02\n...1111: HTTP 503');
  expect(ru('sheets: daily values, tax summary written')).toBe('таблицы: записано: дневные балансы, налоговая сводка');
  expect(ru('!closed positions: 4 of 2025, 2026, lots of 3, 1 left (closed.lots failed) · 10:02')).toBe('!закрытые позиции: 4 за 2025, 2026, лоты по позициям: 3, осталось: 1 (не удалось: closed.lots) · 10:02');
  expect(ru('AAAA')).toBe('AAAA');
  expect(ru('--')).toBe('--');
});

test('the reason of a failure keeps the words of Google and of the owner', () => {
  expect(ru('Google Sheets 403 on read header of demo_tab: The caller does not have permission (no access to this spreadsheet with this Google account)'))
    .toBe('Google Sheets 403, чтение заголовка demo_tab: The caller does not have permission (у этого аккаунта Google нет доступа к таблице)');
  expect(ru('cannot read "read" as number')).toBe('не удалось прочитать «read» как число');
});

// words that are the same in Russian: names of sites, pages, tabs, fields and buttons, formats
const SAME = /https?:\S+|\b(Fidelity|mykplan|ADP|Workforce|Google|Sheets|Identity|Services|OAuth|Client|URL|PDF|JSON|JSONP|Chrome|Mac|Tampermonkey|GM_addElement|Positions|Closed positions|accounts|window\.\S+|x-csrf-token|HTTP|GET|POST|Sector|Ex-date|Dist\. yield|Myself|Pay|Tax|Statements|val|disp|value|date|number|html|api|id|as of|Pending activity|(cost basis|proceeds) per share|fix in|Symbol|yield)\b|"[^"]*"|\{[^}]*\}|\b\w+[._]\w+|\b[a-z]+[A-Z]\w*/g;
const SHARED = ['parse.ts', 'realized.ts', 'dividend-history.ts', 'chart.ts', 'beta.ts', 'transactions.ts', 'tax-summary.ts', 'tax.ts', 'contract.ts', 'adp/mykplan.ts', 'adp/workforce.ts', 'sheets/client.ts', 'sheets/gis.ts', 'sheets/sync.ts'];

test('every line the script and the readers can make has its Russian one', () => {
  const SCRIPT = join(__dirname, '../../userscript');
  const files = readdirSync(SCRIPT).filter((f) => /\.ts$/.test(f) && !/\.test\.ts$/.test(f) && !/^(header|inject|signin|watch|beta-sync)\.ts$/.test(f)).map((f) => join(SCRIPT, f)).concat(SHARED.map((f) => join(__dirname, '..', f)));
  const left = files.flatMap((f) => messagesIn(f).filter((s) => s.length < 900 && !/^Bearer /.test(s)).filter((s) => /[A-Za-z]{3,}/.test(ru(s).replace(SAME, ''))).map((s) => `${f.slice(f.indexOf('/src/') + 5)}: ${s} -> ${ru(s)}`));
  expect(left).toEqual([]);
});

test('every reason a filter cannot be read has its Russian line', () => {
  const errors = ALL_COL_TYPES.flatMap((type) => ['/(/', '>zzz', 'zzz..5', '5..zzz', '..', '<', 'zzz', '>='].map((f) => compileFilter(f, type)).flatMap((r) => (r && !r.ok ? [r.error] : [])));
  expect(errors.length).toBeGreaterThan(5);
  expect(errors.filter((e) => !/[А-Яа-я]/.test(ru(e)) || /cannot|needs|invalid| as /.test(ru(e)))).toEqual([]);
});

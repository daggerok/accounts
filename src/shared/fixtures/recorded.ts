/// <reference types="node" />
/// <reference lib="esnext" />
// The recorded answers of Fidelity's JSON reads (review FT13, 2026-12-08), made-up values in the shapes seen live: read
// from the .json files beside this one, so a test runs the real parser on the real shape instead of rows built by hand
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (name: string): unknown => JSON.parse(readFileSync(join(__dirname, name), 'utf8'));

/** POST .../transactions/history: `window` = one month read with its tricky rows, `empty` = an answer with no rows */
export const TRANSACTIONS_ANSWERS = read('transactions.json') as { window: unknown; empty: unknown };
/** POST .../BalanceHistory, newest first, with one point that is not a day and one without a number */
export const BALANCE_HISTORY_ANSWER: unknown = read('balance-history.json');

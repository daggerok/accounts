/// <reference types="bun" />
/// <reference lib="esnext" />
// The runner of the Fidelity tab's jobs (jobs.ts) with fake storage, sheet and clock. Made-up values only
import { expect, test } from 'bun:test';
import type { Dataset } from '../shared/model';
import { runJob, type Job, type JobDeps } from './jobs';

const DS = { accounts: [], positions: [{ symbol: 'AAA' }], builtAt: '2026-01-02T10:00:00.000Z' } as unknown as Dataset;

function fakes(start: Dataset | null = DS) {
  const log: string[] = [];
  let stored = start;
  let now = 1_000_000;
  const deps: JobDeps = {
    storedDataset: () => stored,
    setDataset: (ds) => { stored = ds; log.push(`write ${JSON.stringify((ds as unknown as { note?: string }).note ?? null)}`); },
    saveSets: async (sets) => { log.push(`sheet ${sets.join(',')}`); return true; },
    status: (line) => log.push(`status ${line}`),
    announce: (level, words) => log.push(`notice ${level} ${words.length}`),
    failJob: (job, err) => log.push(`failed ${job} ${err instanceof Error ? err.message : String(err)}`),
    now: () => now,
  };
  return { deps, log, tick: (ms: number) => { now += ms; }, put: (ds: Dataset) => { stored = ds; }, get: () => stored };
}

const job = (over: Partial<Job<{ n: number }>> = {}): Job<{ n: number }> => ({
  name: 'betas',
  label: 'beta',
  gapMs: 60_000,
  read: async () => ({ n: 3 }),
  merge: (latest, run) => ({ ...latest, note: `n=${run.n}` } as unknown as Dataset),
  set: 'betas',
  done: (run, saved) => ({ status: `beta: ${run.n} saved=${saved}`, notice: { level: 'ok', words: [{ key: 'x' }] } }),
  ...over,
});

test('a job reads, writes the dataset, fills the sheet, then says so', async () => {
  const f = fakes();
  const r = runJob(job(), f.deps);
  await r.run();
  expect(f.log).toEqual(['status beta: reading…', 'write "n=3"', 'sheet betas', 'status beta: 3 saved=true', 'notice ok 1']);
  expect(r.tried()).toBe(1_000_000);
});

test('the retry gap of the tab is respected, counted from the last start', async () => {
  const f = fakes();
  let reads = 0;
  const r = runJob(job({ read: async () => ({ n: ++reads }) }), f.deps);
  await r.run();
  f.tick(59_999);
  await r.run();
  expect(reads).toBe(1);
  f.tick(1);
  await r.run();
  expect(reads).toBe(2);
});

test('a job that may not run does not count as a try; one without a fit dataset does', async () => {
  const f = fakes();
  let may = false;
  const r = runJob(job({ canRun: () => may }), f.deps);
  await r.run();
  expect(r.tried()).toBe(0);
  may = true;
  const empty = runJob(job({ ready: (ds) => ds.accounts.length > 0 }), f.deps);
  await empty.run();
  expect(empty.tried()).toBe(1_000_000);
  expect(f.log).toEqual([]);
  // no stored dataset at all: nothing is read either
  const none = fakes(null);
  await runJob(job(), none.deps).run();
  expect(none.log).toEqual([]);
});

test('the dataset is read again right before the write: another job\'s write in between is kept', async () => {
  const f = fakes();
  const r = runJob(job({
    read: async () => { f.put({ ...DS, ranges: { made: 'up' } } as unknown as Dataset); return { n: 1 }; },
  }), f.deps);
  await r.run();
  expect((f.get() as unknown as { ranges: unknown; note: string })).toMatchObject({ ranges: { made: 'up' }, note: 'n=1' });
});

test('an answer not worth keeping writes nothing and fills no sheet; done still speaks', async () => {
  const f = fakes();
  await runJob(job({ keep: () => false }), f.deps).run();
  expect(f.log).toEqual(['status beta: reading…', 'status beta: 3 saved=false', 'notice ok 1']);
});

test('kept runs after the write and before the sheet; a done without a notice stays quiet', async () => {
  const f = fakes();
  await runJob(job({ kept: () => f.log.push('kept'), done: () => ({ status: 'quiet' }) }), f.deps).run();
  expect(f.log).toEqual(['status beta: reading…', 'write "n=3"', 'kept', 'sheet betas', 'status quiet']);
});

test('a failure puts "!" on the panel and announces the failed job; a long line is cut when the job asks', async () => {
  const f = fakes();
  await runJob(job({ read: async () => { throw new Error('made-up 500'); } }), f.deps).run();
  expect(f.log).toEqual(['status beta: reading…', 'status !beta: made-up 500', 'failed betas made-up 500']);
  const g = fakes();
  await runJob(job({ name: 'performance', label: 'investment results', failMax: 30, read: async () => { throw new Error('x'.repeat(100)); } }), g.deps).run();
  expect(g.log[1]).toBe(`status ${`!investment results: ${'x'.repeat(100)}`.slice(0, 30)}`);
  expect(g.log[2]!.startsWith('failed performance ')).toBe(true);
});

/// <reference lib="esnext" />
// One runner for the Fidelity tab's jobs that read something once in a while and keep it in the stored dataset
// (review TS2): betas, price ranges, investment results, tax summary. Each job says what it reads and how the answer
// goes into the dataset; the runner keeps the order they all had by hand: the retry gap of this tab, the panel line
// while reading, the dataset read again right before the write (another job may have written meanwhile), the sheet,
// the panel line and the notice, and on a failure the panel line with "!" and the failed-job notice. The requests are
// the job's own `read`: the runner adds none
import type { Dataset } from '../shared/model';
import type { NoticeLevel } from '../shared/notice';
import type { Word, jobFailed } from '../shared/notice-words';
import type { DataSet } from '../shared/sheets/sync';

export type JobName = Parameters<typeof jobFailed>[0];

/** what the job leaves when it is done: the panel line and, when it speaks, the notice */
export interface JobDone { status: string; notice?: { level: NoticeLevel; words: Word[] } }

export interface Job<R> {
  name: JobName;
  /** the panel's words for the job: "<label>: reading…", "!<label>: <error>" */
  label: string;
  /** a run at most this often in this tab, counted from the last start (0: no gap of its own) */
  gapMs: number;
  /** anything else that must hold before the start counts as a try (a Tampermonkey grant, accounts on this page) */
  canRun?: () => boolean;
  /** the stored dataset is fit for this job (betas: held positions; performance: accounts on this page) */
  ready?: (stored: Dataset) => boolean;
  /** the requests of the job and the checks of their answers */
  read: (stored: Dataset) => Promise<R>;
  /** whether this answer goes into the dataset and the sheet (default yes) */
  keep?: (run: R) => boolean;
  /** the dataset with the answer in it; `latest` is the stored dataset read again right before the write */
  merge: (latest: Dataset, run: R) => Dataset;
  /** after the dataset is written, before the sheet */
  kept?: (run: R) => void;
  /** the sheet's data set this job fills */
  set: DataSet;
  done: (run: R, saved: boolean, stored: Dataset) => JobDone;
  /** the failure line on the panel is cut to this length (only some jobs did) */
  failMax?: number;
}

export interface JobDeps {
  storedDataset: () => Dataset | null;
  setDataset: (ds: Dataset) => void;
  saveSets: (sets: DataSet[]) => Promise<boolean>;
  status: (line: string) => void;
  announce: (level: NoticeLevel, words: Word[]) => void;
  failJob: (job: JobName, err: unknown) => void;
  now: () => number;
}

/** a job of one tab: `run` starts it when due by its own gap, `tried` is the time of its last start (0: never) */
export interface JobRunner { run: () => Promise<void>; tried: () => number }

export function runJob<R>(job: Job<R>, deps: JobDeps): JobRunner {
  let tried = 0;
  const run = async (): Promise<void> => {
    if (job.gapMs > 0 && deps.now() - tried < job.gapMs) return;
    if (job.canRun && !job.canRun()) return;
    tried = deps.now();
    try {
      const stored = deps.storedDataset();
      if (!stored || (job.ready && !job.ready(stored))) return;
      deps.status(`${job.label}: reading…`);
      const answer = await job.read(stored);
      let saved = false;
      if (!job.keep || job.keep(answer)) {
        deps.setDataset(job.merge(deps.storedDataset() ?? stored, answer));
        job.kept?.(answer);
        saved = await deps.saveSets([job.set]);
      }
      const done = job.done(answer, saved, stored);
      deps.status(done.status);
      if (done.notice) deps.announce(done.notice.level, done.notice.words);
    } catch (err) {
      const line = `!${job.label}: ${err instanceof Error ? err.message : String(err)}`;
      deps.status(job.failMax ? line.slice(0, job.failMax) : line);
      deps.failJob(job.name, err);
    }
  };
  return { run, tried: () => tried };
}

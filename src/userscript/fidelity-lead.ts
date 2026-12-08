/// <reference lib="esnext" />
// One working Fidelity tab (review FT8): among the open Fidelity portfolio tabs one leads. Only it runs the due API reads
// (runDue), the sheet queue and the 👀 syncs; another tab still reads the grid it shows and keeps the copy, then asks
// the lead to write it and to run the due reads (`LeadAsk` in Tampermonkey storage). Before this two Fidelity tabs each
// read the same data from Fidelity and wrote the same sets to the sheet, their parts interleaved. The lead is the same
// as the ADP one (adp-sync.ts mayLead): claimed on load, renewed every 30 s, given up when the page goes, taken over
// when its holder stops beating
import { mayLead, type Lead } from './adp-sync';
import { DATA_SETS, type DataSet } from '../shared/sheets/sync';

/** Tampermonkey storage as the lead needs it (tests pass one shared Map for two tabs) */
export interface LeadStore { get: (key: string) => unknown; set: (key: string, value: unknown) => void; del: (key: string) => void }

export interface TabLead {
  /** take the lead when it is free, stale or this tab's own (renews its time); true when this tab leads now */
  claim: () => boolean;
  leads: () => boolean;
  /** the page goes: the lead is free at once for another tab */
  release: () => void;
}

export function tabLead(store: LeadStore, key: string, me: string, now: () => number): TabLead {
  const leads = (): boolean => { const l = store.get(key) as Partial<Lead> | null; return !!l && l.id === me; };
  return {
    claim: () => {
      const t = now();
      if (mayLead(store.get(key), me, t)) store.set(key, { id: me, at: t });
      return leads();
    },
    leads,
    release: () => { if (leads()) store.del(key); },
  };
}

/** what a waiting tab asks the lead to do: write these sets, run the due reads (`asked`: a sync the owner asked for) */
export interface LeadAsk { at: number; sets: DataSet[]; due: boolean; asked: boolean }
/** an ask nobody took for this long is dropped (the next read asks again) */
export const ASK_FRESH_MS = 10 * 60_000;

/** the stored ask, or null when it is missing, malformed or stale */
export function askOf(raw: unknown, now: number): LeadAsk | null {
  const a = raw as Partial<LeadAsk> | null;
  if (!a || typeof a !== 'object' || typeof a.at !== 'number' || !Array.isArray(a.sets)) return null;
  if (now - a.at > ASK_FRESH_MS || a.at > now + 60_000) return null;
  return { at: a.at, sets: DATA_SETS.filter((d) => a.sets!.includes(d)), due: a.due === true, asked: a.asked === true };
}

/** one more ask on top of the stored one: the sets joined, the due reads asked when either asks them */
export function addAsk(raw: unknown, more: { sets?: readonly DataSet[]; due?: boolean; asked?: boolean }, now: number): LeadAsk {
  const was = askOf(raw, now);
  const sets = new Set<DataSet>((was ? was.sets : []).concat(more.sets ?? []));
  return { at: now, sets: DATA_SETS.filter((d) => sets.has(d)), due: (was?.due ?? false) || more.due === true, asked: (was?.asked ?? false) || more.asked === true };
}

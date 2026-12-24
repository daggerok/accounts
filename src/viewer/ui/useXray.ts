/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { positionsIn } from '../app/derive';
import { LOOK, heldFunds } from '../app/look-through-feed';
import { xrayOf, type Xray } from '../app/xray';
import { useFeed } from './useFeed';
import { usePref } from './useStore';

/** `waits`: on, and the holdings are read for the first time; `view`: null while off or waiting */
export interface XrayState { on: boolean; waits: boolean; view: Xray | null }
const NONE: string[] = [];
/** X-ray of the shown accounts. The holdings are asked only while it is on and the card is drawn (`used`) */
export function useXray(ds: Dataset, accounts: Account[], used = true): XrayState {
  const on = usePref('xray') && used;
  const held = useMemo(() => (on ? heldFunds(ds.positions) : NONE), [ds, on]);
  const state = useFeed(LOOK, on && held.length > 0, held);
  const hasFund = useMemo(() => on && heldFunds(positionsIn(ds, accounts)).length > 0, [on, ds, accounts]);
  const waits = hasFund && !state;
  const seen = on ? state : null;
  const view = useMemo(() => (on && !waits ? xrayOf(ds, accounts, seen) : null), [on, waits, ds, accounts, seen]);
  return useMemo(() => ({ on, waits, view }), [on, waits, view]);
}

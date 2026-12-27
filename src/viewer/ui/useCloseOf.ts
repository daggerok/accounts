/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { Txn } from '../../shared/transactions';
import { closes } from '../app/data';
import type { CloseOf } from '../app/invested';
import { trCloseOn, trIndex } from '../app/total-return';
import { useStore } from './useStore';

/** the closes a share transfer is valued at (app/invested.ts), the one rule of every reader of the money moves; before
 * the stored closes are loaded it gives none, so the estimate shows */
export function useCloseOf(rows: readonly Txn[] | undefined): CloseOf {
  const store = useStore(closes);
  return useMemo(() => trCloseOn(store, trIndex(rows ?? [])), [store, rows]);
}

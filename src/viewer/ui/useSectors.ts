/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { Dataset } from '../../shared/model';
import { CRITERIA } from '../app/criteria-feed';
import { heldSymbols } from '../app/feeds';
import { lacksSector, withSectors } from '../app/sector-names';
import { useFeed } from './useFeed';

const NONE: string[] = [];
/** the dataset of every page with the missing sectors filled from the Stocks app (app/sector-names.ts); the file is asked for only while a security lacks one */
export function useSectors(ds: Dataset | null): Dataset | null {
  const lacks = useMemo(() => !!ds && ds.positions.some(lacksSector), [ds]);
  const held = useMemo(() => (ds && lacks ? heldSymbols(ds.positions) : NONE), [ds, lacks]);
  const state = useFeed(CRITERIA, lacks, held);
  return useMemo(() => (ds && lacks ? withSectors(ds, state) : ds), [ds, lacks, state]);
}

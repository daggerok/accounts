/// <reference lib="esnext" />
import { useSyncExternalStore } from 'react';
import { listCount } from '../app/column-groups';

// how many lists of groups the columns window draws at the current window width (app/column-groups.ts listCount)
const subscribe = (cb: () => void) => { window.addEventListener('resize', cb); return () => window.removeEventListener('resize', cb); };
export const useListCount = (): number => useSyncExternalStore(subscribe, () => listCount(window.innerWidth), () => listCount(1440));

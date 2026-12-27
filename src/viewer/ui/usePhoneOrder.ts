import { useMemo } from 'react';
import { phoneOrder } from '../app/phone-order';
import { PHONE_QUERY, useMedia } from './useMedia';

/** the columns as a table draws them: on a phone the main number stands next to the name (app/phone-order.ts), wider screens keep the table's own order */
export function usePhoneOrder<C extends { main?: boolean }>(cols: C[]): C[] {
  const phone = useMedia(PHONE_QUERY);
  return useMemo(() => (phone ? phoneOrder(cols) : cols), [phone, cols]);
}

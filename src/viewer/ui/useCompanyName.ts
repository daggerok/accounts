/// <reference lib="esnext" />
import { useEffect, useState } from 'react';
import { loadCompanyName } from '../app/company-name';

// The Stocks name of a ticker for the Fundamentals window head (app/company-name.ts): undefined while it loads or before
// the window was first opened (`on`), null when there is none, else the name
export function useCompanyName(ticker: string | null, on: boolean): string | null | undefined {
  const [name, setName] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!on || !ticker) return undefined;
    let cancelled = false;
    void loadCompanyName(ticker).then((n) => { if (!cancelled) setName(n); });
    return () => { cancelled = true; };
  }, [ticker, on]);
  return name;
}

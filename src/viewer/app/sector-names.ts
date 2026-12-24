/// <reference lib="esnext" />
// A sector for the securities Fidelity gives none (owner 2026-12-24: "why this is other? looks like incorrect.."): on that
// day the Positions page itself showed "--" for RTX, PWR and VRSN, so they fell into Other. The Stocks app publishes a
// sector for every company (its criteria file, app/criteria-feed.ts), under other names: both name the same eleven
// sectors, so a Stocks name is turned into Fidelity's and one sector is never two slices. Pure
import type { Dataset, Position } from '../../shared/model';
import type { CriteriaState } from './criteria-feed';
import { sectorName } from './derive';

/** Fidelity's name of a sector by the Stocks app's; the ones not here (Energy, Industrials, Utilities) are the same */
const FIDELITY_NAME: Record<string, string> = {
  'Basic Materials': 'Materials', 'Communication Services': 'Communication services', 'Consumer Cyclical': 'Consumer discretionary',
  'Consumer Defensive': 'Consumer staples', 'Financial Services': 'Financials', Healthcare: 'Health care', 'Real Estate': 'Real estate', Technology: 'Information technology',
};
export const stocksSector = (name: string): string => FIDELITY_NAME[name] ?? name;

/** a security with no sector that is no fund: the Sector cut would call it Other */
export const lacksSector = (p: Position): boolean => p.kind === 'position' && !sectorName(p);

/** the dataset with the sector of the Stocks app on the securities that lack one; the same object when nothing changes */
export function withSectors(ds: Dataset, state: CriteriaState | null): Dataset {
  const entries = state?.stocks?.entries;
  if (!entries) return ds;
  let changed = false;
  const positions = ds.positions.map((p) => {
    const sector = lacksSector(p) ? entries[p.symbol]?.sector : undefined;
    if (typeof sector !== 'string' || !sector) return p;
    changed = true;
    return { ...p, sector: stocksSector(sector) };
  });
  return changed ? { ...ds, positions } : ds;
}

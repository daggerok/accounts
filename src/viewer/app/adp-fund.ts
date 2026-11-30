/// <reference lib="esnext" />
// The official documents of the 401k's fund (owner 2026-11-30: "better to get official info from official site of that
// fund", the links the owner gave): fact sheet, disclosure, fees and guidelines of the State Street S&P 500 Index
// Securities Lending Series Fund, Class X (CUSIP 856917737, a collective investment trust with no public ticker)
export interface FundDoc { label: string; url: string }
export interface FundInfo { match: RegExp; name: string; kind: string; benchmark: string; isin: string; docs: FundDoc[] }

const PRT = 'https://prtdocs.newriver.com/adpret/';
export const FUNDS: FundInfo[] = [{
  match: /S&P\s*500\s*Index\s*Securities\s*Lending|SP\s*500\s*INDEX\s*SEC/i,
  name: 'State Street S&P 500 Index Securities Lending Series Fund, Class X',
  kind: 'Collective investment trust (no public ticker)',
  benchmark: 'S&P 500',
  isin: 'US8569177376',
  docs: [
    { label: 'Fact sheet', url: `${PRT}FS856917737.pdf` },
    { label: 'Fund description', url: `${PRT}FD856917737.pdf` },
    { label: 'Fund profile', url: `${PRT}WEB856917737.pdf` },
    { label: 'Strategy', url: `${PRT}SDDUSEQUITYINDEX.pdf` },
    { label: 'Fees', url: `${PRT}FEESSGA.pdf` },
    { label: 'Declaration of trust', url: `${PRT}SSGA_DOT.pdf` },
    { label: 'Operating guidelines', url: `${PRT}SSGA_DC_Series_Fund_operating_guidelines.pdf` },
    { label: 'Markets Insider', url: 'https://markets.businessinsider.com/funds/state-street-sp-500-index-securities-lending-series-fund-class-x-us8569177376' },
  ],
}];

/** what is known of a fund by the name mykplan prints, or null */
export const fundInfo = (name: string): FundInfo | null => FUNDS.find((f) => f.match.test(name)) ?? null;

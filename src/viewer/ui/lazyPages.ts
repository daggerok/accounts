/// <reference lib="esnext" />
import { lazyPage } from './lazyPage';

// Summary and Positions come with the app; the other pages, the Guide and ⚙️ Settings are chunks of their own, loaded the
// first time they are shown (review PERF1, 2026-12-08: one 975 KB file was parsed before the first paint)
const load = {
  categories: () => import('./Categories'),
  dividends: () => import('./DivAnalytics'),
  growth: () => import('./GrowthAnalytics'),
  calendar: () => import('./DividendCalendar'),
  dip: () => import('./FindTheDip'),
  defunds: () => import('./LookThrough'),
  quality: () => import('./QualityScreener'),
  rating: () => import('./DividendRating'),
  metrics: () => import('./Metrics'),
  closed: () => import('./Closed'),
  activity: () => import('./Activity'),
  adpActivity: () => import('./AdpActivity'),
  reports: () => import('./Reports'),
  taxes: () => import('./Taxes'),
  payTaxes: () => import('./PayTaxes'),
  noticesMap: () => import('./NoticesMap'),
  guide: () => import('./Guide'),
  fundamentals: () => import('./Fundamentals'),
  settings: () => import('./SettingsPanel'),
};

/** the parts under Summary sit on one page: their chunks are fetched right after Summary draws, not on first reach */
export const preloadChain = (): void => { for (const k of ['metrics', 'categories', 'growth', 'rating', 'dividends', 'calendar', 'taxes'] as const) void load[k](); };
export const Categories = lazyPage(() => load.categories().then((m) => m.Categories));
export const DivAnalytics = lazyPage(() => load.dividends().then((m) => m.DivAnalytics));
export const GrowthAnalytics = lazyPage(() => load.growth().then((m) => m.GrowthAnalytics));
export const DividendCalendar = lazyPage(() => load.calendar().then((m) => m.DividendCalendar));
export const FindTheDip = lazyPage(() => load.dip().then((m) => m.FindTheDip));
export const QualityScreener = lazyPage(() => load.quality().then((m) => m.QualityScreener));
export const LookThrough = lazyPage(() => load.defunds().then((m) => m.LookThrough));
export const DividendRating = lazyPage(() => load.rating().then((m) => m.DividendRating));
export const Metrics = lazyPage(() => load.metrics().then((m) => m.Metrics));
export const Closed = lazyPage(() => load.closed().then((m) => m.Closed));
export const Activity = lazyPage(() => load.activity().then((m) => m.Activity));
export const AdpActivity = lazyPage(() => load.adpActivity().then((m) => m.AdpActivity));
export const Reports = lazyPage(() => load.reports().then((m) => m.Reports));
export const Taxes = lazyPage(() => load.taxes().then((m) => m.Taxes));
export const PayTaxes = lazyPage(() => load.payTaxes().then((m) => m.PayTaxes));
export const NoticesMap = lazyPage(() => load.noticesMap().then((m) => m.NoticesMap));
export const Guide = lazyPage(() => load.guide().then((m) => m.Guide));
export const FundamentalsHost = lazyPage(() => load.fundamentals().then((m) => m.FundamentalsHost));
export const SettingsPanel = lazyPage(() => load.settings().then((m) => m.SettingsPanel));
export const SettingsTools = lazyPage(() => load.settings().then((m) => m.SettingsTools));

/** every chunk above, loaded: a test of the whole App awaits it first, so a page draws inside the act() that shows it */
export const loadPages = (): Promise<unknown> => Promise.all(Object.values(load).map((l) => l()));

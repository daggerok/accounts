/// <reference lib="esnext" />
import { useId, useState } from 'react';
import { t } from '../app/i18n';
import { qty, siteDate, usd } from '../app/format';
import { chipTexts } from '../app/trade-chip';
import type { DayTrade } from '../../shared/trades-today';
import { Tip } from './Tip';

// The chips of a position bought or sold on the last trading day (owner 2026-12-19: Fidelity tints such rows, ours also says how many shares):
// `B +0.5`, `S -0.2` in the symbol cell, in the theme colour (never green or red: those mean profit and loss). The text is
// app/trade-chip.ts; resting the pointer or the keys on a chip opens a tooltip over the page (ui/Tip.tsx) with the day's
// numbers. Fidelity's history names the day, not the time of day, so the tooltip names the day and gives the price
// `inline`: on a phone the chips stand in the second line, before the name (owner 2026-12-27), and scroll with it
export function TradeChips({ trade, symbol, inline = false }: { trade: DayTrade; symbol: string; inline?: boolean }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const id = useId();
  const texts = chipTexts(trade);
  return (
    <span ref={setAnchor} className={`${inline ? 'mr-1 inline-flex align-top' : 'flex flex-none'} items-center gap-1 outline-none keys-focus:ring-1 keys-focus:ring-brand`} tabIndex={0} aria-describedby={open ? id : undefined} data-tips data-trade-chips={symbol}
      onPointerEnter={() => setOpen(true)} onPointerLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
      {texts.map((text) => <span key={text} className="rounded border border-brand-line bg-brand-soft px-1 text-[10px] font-semibold leading-4 text-brand-ink" data-trade-chip>{text}</span>)}
      {open && <Tip id={id} anchor={anchor} width={240} passive>
        <b>{t('{symbol}: traded on {date}', { symbol, date: siteDate(trade.day) })}</b>
        {trade.bought > 0 && <span>{t('Bought: {n} shares', { n: qty(trade.bought) })}</span>}
        {trade.sold > 0 && <span>{t('Sold: {n} shares', { n: qty(trade.sold) })}</span>}
        {trade.price !== null && <span>{t('Price of the last trade: {price}', { price: usd(trade.price) })}</span>}
      </Tip>}
    </span>
  );
}

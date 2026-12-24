/// <reference lib="esnext" />
import { useRef, useState } from 'react';
import { t } from '../app/i18n';
import { CORNER_BUTTON, ExpandIcon } from './icons';
import { CardHead } from './CardHead';
import { How } from './HowCheck';
import { Zoom } from './Zoom';
import { usePulse } from './usePulse';
import type { PulseMark } from '../app/pulse';

// A card of the Summary: the title in the brand colour, its tools and ⤢. Each card is as tall as its content and the cards
// pack into columns (owner 2026-11-23: plates sized by their content, a shorter page on desktop)
// `expand`: the card's full view, opened big over the page by ⤢ (owner 2026-11-23: maximize for every plate where it
// makes sense, more rows and details there)
// `lead` sits right after the title, `tools` at the top right corner; `bigTools` only in the full view, before the
// tools: what the card itself shows in its body and the full view has no room for there (the Upcoming dividends order)
// `how`: how the card's numbers are computed, the tooltip of a ? after the tools, before ⤢ (HowCheck.tsx)
// `ownHead`: the children draw the title (with CardTitle) in a head of their own: the Accounts card, whose head row is
// the column head of its table (owner 2026-12-09: "lets implement our options as table headers")
// `pulse`: what the card shows and the data version it came from: the border glows when new data changed it (app/pulse.ts)
// `ownHeight`: in a CardRow this card stays as tall as its content, its row neighbours still stretch (owner 2026-12-24, Passive
// income diversification: a short donut beside the long Yield by holding)
export function Card({ id, title, titleHint, children, tools, lead, how, expand, bigTools, pulse, ownHead = false, ownHeight = false }: { id: string; title: string; titleHint: string; children: React.ReactNode; tools?: React.ReactNode; lead?: React.ReactNode; how?: React.ReactNode; expand?: React.ReactNode; bigTools?: React.ReactNode; pulse?: PulseMark; ownHead?: boolean; ownHeight?: boolean }) {
  const [open, setOpen] = useState(false);
  const glowing = usePulse(pulse, title);
  const box = useRef<HTMLElement>(null);
  return (
    // the room under a card is the padding of its slot, not a margin: a browser drops the bottom margin of the last card
    // of a column unless that column is the last one, so the box of the columns was 16 or 24 px shorter or not, and what
    // came under it stood at a different distance each time (owner 2026-12-06: "more inconsistency")
    <div className={`flex break-inside-avoid flex-col pb-4 lg:pb-6${ownHeight ? ' self-start' : ''}`} data-card-slot>
    <section ref={box} className="card flex w-full flex-1 flex-col gap-3" style={{ viewTransitionName: `card-${id}` } as React.CSSProperties} data-card={id} data-pulse={glowing ? 'on' : undefined}>
      {/* on a phone the chips start on the title's line, right after it, and run on to the next lines (owner 2026-11-27:
          "start chips on the same line after Accounts with our spacing"); index.css .card-head */}
      {/* the expand icon sits as far from the top right corner as the title from the top left (owner 2026-11-24) */}
      {!ownHead && <CardHead title={title} hint={titleHint} lead={lead} tools={<>{tools}{how && <How>{how}</How>}{expand && <button type="button" className={CORNER_BUTTON} title={t('Open big')} onClick={() => setOpen(true)} data-expand><ExpandIcon /></button>}</>} />}
      {children}
      {/* always mounted: a list that empties under an open window (a pill switched) must not drop the window; it shows the card's own view then */}
      <Zoom open={open} title={title} hint={titleHint} tools={lead || tools || bigTools ? <>{lead}{bigTools}{tools}</> : undefined} origin={box} onClose={() => setOpen(false)}>{expand ?? children}</Zoom>
    </section>
    </div>
  );
}

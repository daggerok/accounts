import { usd, usd0 } from '../app/format';

/** dollars with cents where the card has the room, whole dollars in a card under 384 px (a container query of the box around) */
export function RoomMoney({ v }: { v: number }) {
  return <><span className="@sm:hidden" data-money="whole">{usd0(v)}</span><span className="hidden @sm:inline" data-money="cents">{usd(v)}</span></>;
}

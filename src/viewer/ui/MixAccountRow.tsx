// A row of the combined Accounts card. A wide card: the name and its details at the left, the balance and the share at the
// right. A card under 384 px (a phone, a tablet's column): the name and the balance on the first line, the details under
// them, the share and today's change on a line of their own of the full width (owner 2026-12-27: a long name went over
// five lines). The card's own width decides: the list around the rows is the container
export function MixAccountRow({ name, details, balance, share }: { name: React.ReactNode; details: React.ReactNode; balance: React.ReactNode; share: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-2 @sm:flex @sm:items-center @sm:justify-between" data-mix-account>
      <div className="contents @sm:block @sm:min-w-0 @sm:flex-1">
        <div className="font-medium" data-mix-name>{name}</div>
        <div className="order-1 col-span-2 text-xs text-muted" data-mix-details>{details}</div>
      </div>
      <div className="contents @sm:block @sm:text-right">
        <div className="num text-right" data-mix-balance>{balance}</div>
        <div className="order-2 col-span-2 text-xs text-muted" data-mix-share>{share}</div>
      </div>
    </div>
  );
}

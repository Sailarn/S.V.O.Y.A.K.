import { answererPrice, type OpenQuestion } from '@svoyak/protocol';
import type { ReactNode } from 'react';

/** The theme and price a special question plays for: the cat's own theme once it has someone
 *  to play it, the board's until then; the board's price under an auction, whose bids the
 *  auction shows itself, and otherwise what the answer will be worth. */
export function bannerCell(
  open: OpenQuestion,
  boardTheme: string,
  boardPrice: number,
): { theme: string; price: number } {
  const handedOver = open.race?.winnerSeat != null;
  return {
    theme: (handedOver ? open.secretTheme : undefined) ?? boardTheme,
    price: open.kind === 'stake' ? boardPrice : answererPrice(open, boardPrice),
  };
}

/** A special question's theme and price, large above whatever it asks for first — its kind,
 *  the hand-over, the price, the auction, the stakes — so a table that wasn't watching the
 *  pick still knows what it is playing for. */
export function CellBanner({
  cell,
  children,
}: {
  cell: { theme: string; price: number };
  children: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <div className="flex shrink-0 flex-col items-center gap-1 px-3 pt-3 text-center">
        <span className="max-w-full break-words font-bold font-display text-far-md tracking-display">
          {cell.theme}
        </span>
        <span className="font-bold font-mono text-far-lg text-gold-400 tabular-nums leading-none">
          {cell.price}
        </span>
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}

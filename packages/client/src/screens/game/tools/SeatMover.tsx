import type { SeatView } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Dialog } from '@/components/feedback/Dialog';
import { cn } from '@/lib/cn';

/** Every seat of the room, who sits in it and what it holds — the seat's own score, and the
 *  nickname bound to it when that is not who sits there now. Tap the person to move, then
 *  the seat they belong in: an occupied seat swaps the two, an empty one takes the person
 *  alone. Scores stay with their seats (D-64). */
export function SeatMover({
  seats,
  seatCount,
  onMove,
}: {
  seats: SeatView[];
  seatCount: number;
  onMove: (from: number, to: number) => void;
}) {
  const { t } = useTranslation();
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const bySeat = new Map(seats.map((seat) => [seat.seat, seat]));
  const moving = from === null ? undefined : bySeat.get(from);
  const displaced = to === null ? undefined : bySeat.get(to);

  const choose = (number: number) => {
    if (from === null) {
      if (bySeat.has(number)) setFrom(number);
      return;
    }
    if (number === from) setFrom(null);
    else setTo(number);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-fg-muted text-sm">
        {moving ? t('tools.seats.pickTarget', { name: moving.name }) : t('tools.seats.pickPerson')}
      </span>
      {Array.from({ length: seatCount }, (_, index) => index + 1).map((number) => {
        const seat = bySeat.get(number);
        return (
          <button
            key={number}
            type="button"
            onClick={() => choose(number)}
            className={cn(
              'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md border bg-sunken px-3 py-2 text-left',
              number === from
                ? 'border-accent text-fg'
                : 'border-line-subtle text-fg-secondary hover:border-accent',
            )}
          >
            <span className="w-6 shrink-0 font-bold font-mono text-fg-muted">{number}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={cn('truncate font-semibold', seat ? 'text-fg' : 'text-fg-muted')}>
                {seat ? seat.name : t('tools.seats.empty')}
              </span>
              {seat?.boundName ? (
                <span className="truncate text-fg-muted text-sm line-through">
                  {seat.boundName}
                </span>
              ) : null}
            </span>
            {seat ? <Badge>{seat.score}</Badge> : null}
          </button>
        );
      })}
      {moving && to !== null ? (
        <Dialog
          title={
            displaced
              ? t('tools.seats.confirmSwap', { name: moving.name, other: displaced.name })
              : t('tools.seats.confirmMove', { name: moving.name, seat: to })
          }
          description={t('tools.seats.confirm')}
          confirmLabel={t('tools.seats.go')}
          cancelLabel={t('lobby.removeNo')}
          onConfirm={() => onMove(moving.seat, to)}
          onCancel={() => setTo(null)}
        />
      ) : null}
    </div>
  );
}

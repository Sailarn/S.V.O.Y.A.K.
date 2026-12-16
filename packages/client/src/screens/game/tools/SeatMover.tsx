import { MAX_SEATS, MIN_SEATS, type SeatView } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { Dialog } from '@/components/feedback/Dialog';
import { cn } from '@/lib/cn';
import { scoreText } from '@/screens/game/scoreText';

/** Every seat of the room, who sits in it and what it holds — the seat's own score, and the
 *  nickname bound to it when that is not who sits there now. Tap the person to move, then
 *  the seat they belong in: an occupied seat swaps the two, an empty one takes the person
 *  alone. Scores stay with their seats (D-64). Seats are added at the end and taken away
 *  one by one, as in SIGame (D-131); `onRemove` is left out while a seat can't be taken. */
export function SeatMover({
  seats,
  seatCount,
  onMove,
  onAdd,
  onRemove,
}: {
  seats: SeatView[];
  seatCount: number;
  onMove: (from: number, to: number) => void;
  onAdd: () => void;
  onRemove?: (seat: number) => void;
}) {
  const { t } = useTranslation();
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState<number | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);
  const mayRemove = onRemove !== undefined && seatCount > MIN_SEATS;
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
          <div key={number} className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => choose(number)}
              className={cn(
                'flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md border bg-sunken px-3 py-2 text-left',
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
              {seat ? <Badge>{scoreText(seat.score)}</Badge> : null}
            </button>
            {mayRemove ? (
              <IconButton
                icon="trash"
                variant="quiet"
                label={t('tools.seats.remove', { seat: number })}
                onClick={() => setRemoving(number)}
              />
            ) : null}
          </div>
        );
      })}
      {onRemove === undefined ? (
        <span className="text-fg-muted text-sm">{t('tools.seats.removeLater')}</span>
      ) : null}
      <Button
        icon="user-plus"
        className="self-start"
        disabled={seatCount >= MAX_SEATS}
        onClick={onAdd}
      >
        {t('tools.seats.add')}
      </Button>
      {removing !== null && onRemove ? (
        <Dialog
          danger
          title={t('tools.seats.removeTitle', { seat: removing })}
          description={
            bySeat.get(removing)
              ? t('tools.seats.removeHeld', { name: bySeat.get(removing)?.name ?? '' })
              : t('tools.seats.removeEmpty')
          }
          confirmLabel={t('tools.seats.removeGo')}
          cancelLabel={t('lobby.removeNo')}
          onConfirm={() => {
            onRemove(removing);
            setRemoving(null);
          }}
          onCancel={() => setRemoving(null)}
        />
      ) : null}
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

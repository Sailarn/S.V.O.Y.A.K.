import type { RoomView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { type Turn, turnNow } from '@/screens/game/turnNow';

/** What the line says to somebody whose turn it is not. */
function TheirTurn({ turn, names, isHost }: { turn: Turn; names: string[]; isHost: boolean }) {
  const { t } = useTranslation();
  if (names.length > 1) {
    return (
      <span>
        {t('board.turn.tied')} <b className="break-words text-gold-300">{names.join(', ')}</b>.{' '}
        {t(isHost ? 'board.turn.tiedYours' : 'board.turn.tiedHost')}
      </span>
    );
  }
  return (
    <span>
      <b className="break-words text-gold-300">{names[0]}</b>{' '}
      {t(`board.turn.theirs.${turn.action}`)}
      {isHost ? <span className="text-fg-muted">. {t('board.turn.hostToo')}</span> : null}
    </span>
  );
}

/** Whose turn it is, in one line at the top of the stage, the same for picking, giving a cat
 *  away, naming its price, bidding and striking a theme: gold all over for the player whose
 *  turn it is, and their name in gold for everyone else. The host, who may act for them,
 *  is told so. Over a desktop's board it is left out (D-238): the seats are in sight there,
 *  and the mark on one says who picks. */
export function TurnLine({
  room,
  isHost,
  mySeat,
}: {
  room: RoomView;
  isHost: boolean;
  mySeat: number | null;
}) {
  const { t } = useTranslation();
  const turn = turnNow(room);
  if (!turn) return null;

  const mine = turn.seats.length === 1 && turn.seats[0] === mySeat;
  const seats = [...room.seats, ...room.leftSeats];
  const names = turn.seats.flatMap(
    (seat) => seats.find((entry) => entry.seat === seat)?.name ?? [],
  );
  return (
    <div
      role="status"
      className={cn(
        'flex shrink-0 items-center justify-center gap-2 self-center rounded-md px-3 py-1 text-center text-sm',
        mine ? 'bg-gold-400 font-semibold text-ink-1000' : 'text-fg',
        turn.action === 'pick' && 'desk:hidden',
        // The pause's own banner takes this place; the line keeps it for when play resumes.
        room.game?.pausedSince != null && 'invisible',
      )}
    >
      <Icon name="hand" size={16} className={cn('shrink-0', !mine && 'text-gold-300')} />
      {mine ? (
        <span>{t(`board.turn.yours.${turn.action}`)}</span>
      ) : (
        <TheirTurn turn={turn} names={names} isHost={isHost} />
      )}
    </div>
  );
}

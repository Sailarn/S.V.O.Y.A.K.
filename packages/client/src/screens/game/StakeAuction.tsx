import type { SeatView, StakeState } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';

/** Drawn where the board was for the whole length of a `stake` auction —
 *  `chooseAnswerer(bid)` (`docs/12-question-engine.md`) — the same surprise a `secret`
 *  hand-over keeps: the question's own content stays hidden until somebody has won the
 *  right to answer it. Only whoever the turn belongs to (or the host, acting for them) gets
 *  the bid/all-in/pass controls; everyone else just watches the turn move. */
export function StakeAuction({
  seats,
  stake,
  mySeat,
  isHost,
  onBid,
  onPass,
}: {
  seats: SeatView[];
  stake: StakeState;
  mySeat: number | null;
  isHost: boolean;
  onBid: (amount: number) => void;
  onPass: () => void;
}) {
  const { t } = useTranslation();
  const turnSeat = stake.turn[0] ?? null;
  const turnName = seats.find((seat) => seat.seat === turnSeat)?.name ?? '';
  const holderName = seats.find((seat) => seat.seat === stake.highBidder)?.name ?? '';
  const turnScore = seats.find((seat) => seat.seat === turnSeat)?.score ?? 0;
  const canAct = turnSeat !== null && (isHost || mySeat === turnSeat);

  const nextBid = stake.highBid === null ? stake.minimum : stake.highBid + stake.step;
  const nextBidFits =
    (stake.maximum === null || nextBid <= stake.maximum) &&
    nextBid <= Math.max(turnScore, stake.minimum);
  const canAllIn = turnScore > (stake.highBid ?? -1);
  const canPass = stake.highBid !== null;

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-y-auto p-3 text-center">
      <Icon name="gavel" size={48} />
      <div className="flex flex-col gap-1">
        <span className="font-display font-bold text-xl tracking-display">
          {t('board.stake.title')}
        </span>
        <span className="text-fg-muted text-sm">
          {stake.highBid === null
            ? t('board.stake.noBidYet')
            : t('board.stake.highBid', { name: holderName, amount: stake.highBid })}
        </span>
        <span className="sv-label">{t('board.stake.turn', { name: turnName })}</span>
      </div>
      {canAct ? (
        <div className="flex flex-wrap justify-center gap-2">
          {nextBidFits ? (
            <Button variant="accept" onClick={() => onBid(nextBid)}>
              {t('board.stake.bid', { amount: nextBid })}
            </Button>
          ) : null}
          {canAllIn ? (
            <Button variant="secondary" onClick={() => onBid(turnScore)}>
              {t('board.stake.allIn', { amount: turnScore })}
            </Button>
          ) : null}
          {canPass ? (
            <Button variant="ghost" onClick={onPass}>
              {t('board.stake.pass')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

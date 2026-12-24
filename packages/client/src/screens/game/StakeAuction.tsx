import type { SeatView, StakeState } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { AmountField } from '@/components/forms/AmountField';
import { bidRange } from '@/screens/game/bidChoice';

/** «Pass» and «All in» share a row evenly; «Pass» alone takes all of it. */
const HALF = 'min-w-0 flex-1 basis-0 px-2';

/** Any amount the bidder may name (D-86): typed in, within the allowed range on the
 *  auction's own steps, and the bid itself — just the button when only one amount is
 *  allowed. */
function BidChooser({
  range,
  step,
  onBid,
}: {
  range: { lowest: number; highest: number };
  step: number;
  onBid: (amount: number) => void;
}) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState(range.lowest);
  return (
    <>
      {range.highest > range.lowest ? (
        <AmountField
          limits={{ ...range, step }}
          label={t('board.stake.title')}
          onAmount={setAmount}
        />
      ) : null}
      <Button variant="accept" size="lg" block onClick={() => onBid(amount)}>
        {t('board.stake.bid', { amount })}
      </Button>
    </>
  );
}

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

  const range = bidRange(stake, turnScore);
  const canAllIn = turnScore > (stake.highBid ?? -1);
  const canPass = stake.highBid !== null;

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center-safe gap-4 overflow-y-auto p-3 text-center">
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
        <div className="flex w-full max-w-sm flex-col gap-3">
          {range ? (
            // A fresh choice for every new high bid, starting at the lowest raise.
            <BidChooser
              key={`${stake.highBid}:${turnSeat}`}
              range={range}
              step={stake.step}
              onBid={onBid}
            />
          ) : null}
          {/* The two that end a bidder's part in it, well apart: a wrong tap costs the auction. */}
          <div className="flex gap-4">
            {/* The opening bid can't be passed on: «Pass» waits, greyed out, in its place. */}
            <Button
              variant="danger"
              size="lg"
              className={HALF}
              disabled={!canPass}
              onClick={onPass}
            >
              {t('board.stake.pass')}
            </Button>
            {canAllIn ? (
              <Button variant="primary" size="lg" className={HALF} onClick={() => onBid(turnScore)}>
                {t('board.stake.allIn', { amount: turnScore })}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

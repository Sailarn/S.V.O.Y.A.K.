import type { SeatView, StakeAllState } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { HoldButton } from '@/components/core/HoldButton';
import { Icon } from '@/components/core/Icon';
import { AmountField } from '@/components/forms/AmountField';
import { cn } from '@/lib/cn';

/** A seated player's own private stake: anything from nothing up to their own score (D-52),
 *  with all-in one tap away even when the score is not a round number. */
function OwnStake({ score, onStake }: { score: number; onStake: (amount: number) => void }) {
  const { t } = useTranslation();
  const maximum = Math.max(score, 0);
  const [amount, setAmount] = useState(0);

  return (
    <div className="flex w-full max-w-sm flex-col gap-3">
      <span className="sv-label">{t('board.stakeAll.yourStake')}</span>
      {maximum > 0 ? (
        <AmountField
          limits={{ lowest: 0, highest: maximum, step: 0 }}
          label={t('board.stakeAll.yourStake')}
          onAmount={setAmount}
        />
      ) : null}
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="accept" onClick={() => onStake(amount)}>
          {t('board.stakeAll.place', { amount })}
        </Button>
        {maximum > 0 ? (
          <Button variant="primary" onClick={() => onStake(maximum)}>
            {t('board.stakeAll.allIn', { amount: maximum })}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Drawn where the board was while a `stakeAll` question is being staked on
 *  (`docs/12-question-engine.md`): every seated player picks their own stake before the
 *  question shows. Amounts stay private: the table only sees who has staked and who is still
 *  thinking, whom the host may skip one by one (D-236). Judging, one seat at a time from the
 *  host's panel, starts once everyone has. */
export function StakeAllStaking({
  seats,
  stakeAll,
  mySeat,
  onStake,
  onSkip,
}: {
  seats: SeatView[];
  stakeAll: StakeAllState;
  mySeat: number | null;
  onStake: (amount: number) => void;
  /** The host's own: a player still thinking stakes 1 and plays on. */
  onSkip?: ((seat: number) => void) | undefined;
}) {
  const { t } = useTranslation();
  const staking = seats.filter((seat) => stakeAll.seats.includes(seat.seat));
  const mine = seats.find((seat) => seat.seat === mySeat);
  const iAmPending = mine !== undefined && stakeAll.pending.includes(mine.seat);

  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-4 overflow-y-auto p-3 text-center">
      <Icon name="coins" size={48} />
      <div className="flex flex-col gap-1">
        <span className="font-display font-bold text-xl tracking-display">
          {t('board.stakeAll.title')}
        </span>
        <span className="text-fg-muted text-sm">{t('board.stakeAll.staking')}</span>
      </div>
      <ul className="flex flex-wrap justify-center gap-2">
        {staking.map((seat) => {
          const pending = stakeAll.pending.includes(seat.seat);
          return (
            <li
              key={seat.seat}
              className={cn(
                'flex items-center gap-1.5 rounded-sm border px-2 py-1 text-sm',
                pending ? 'border-line-subtle text-fg-muted' : 'border-green-400 text-fg',
              )}
            >
              <Icon name={pending ? 'hourglass' : 'check'} size={14} />
              {pending
                ? t('board.stakeAll.thinking', { name: seat.name })
                : t('board.stakeAll.staked', { name: seat.name })}
              {pending && onSkip ? (
                <HoldButton
                  size="sm"
                  label={t('board.stakeAll.skipPlayer', { name: seat.name })}
                  onHeld={() => onSkip(seat.seat)}
                >
                  {t('board.stakeAll.skip')}
                </HoldButton>
              ) : null}
            </li>
          );
        })}
      </ul>
      {iAmPending ? <OwnStake score={mine.score} onStake={onStake} /> : null}
    </div>
  );
}

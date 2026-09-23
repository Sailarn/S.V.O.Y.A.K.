import type { SeatView, StakeAllState } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { Slider } from '@/components/forms/Slider';
import { cn } from '@/lib/cn';
import { sliderStep } from '@/screens/game/priceChoice';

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
        <Slider
          value={amount}
          min={0}
          max={maximum}
          step={sliderStep({ minimum: 0, maximum, step: 0 })}
          aria-label={t('board.stakeAll.yourStake')}
          onChange={(event) => setAmount(Number(event.target.value))}
        />
      ) : null}
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="accept" onClick={() => onStake(amount)}>
          {t('board.stakeAll.place', { amount })}
        </Button>
        {maximum > 0 ? (
          <Button variant="secondary" onClick={() => onStake(maximum)}>
            {t('board.stakeAll.allIn', { amount: maximum })}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Drawn where the board was while a `stakeAll` question is being staked on
 *  (`docs/12-question-engine.md`): every seated player picks their own stake before the
 *  question shows. Amounts stay private — the table only sees who has staked and who is
 *  still thinking; judging (one seat at a time, from the host's panel) starts once
 *  everyone has. */
export function StakeAllStaking({
  seats,
  stakeAll,
  mySeat,
  onStake,
}: {
  seats: SeatView[];
  stakeAll: StakeAllState;
  mySeat: number | null;
  onStake: (amount: number) => void;
}) {
  const { t } = useTranslation();
  const staking = seats.filter(
    (seat) => stakeAll.pending.includes(seat.seat) || seat.seat in stakeAll.stakes,
  );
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
            </li>
          );
        })}
      </ul>
      {iAmPending ? <OwnStake score={mine.score} onStake={onStake} /> : null}
    </div>
  );
}

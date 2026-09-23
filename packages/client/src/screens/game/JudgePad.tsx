import { JUDGE_MULTIPLIERS } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { signed } from '@/screens/game/feedLine';
import { withMultiplier } from '@/screens/game/verdictAmounts';

const NEUTRAL_STEP = JUDGE_MULTIPLIERS.indexOf(1);

/** The host's verdict (handoff: JudgePad) — whose answer it is, what they typed (or that
 *  they answered aloud), a multiplier for half-answers and bonuses (0.5×–2×, 1× by
 *  default), and the two verdicts, each printing the points it will actually move so the
 *  host never does the arithmetic. Mount it with a `key` per answer: the multiplier starts
 *  back at 1× for every new one. */
export function JudgePad({
  who,
  said,
  amounts,
  onVerdict,
}: {
  who?: string;
  /** What they typed; `null` when they typed nothing in time; absent for an answer given
   *  aloud. */
  said?: string | null;
  /** What a right and a wrong verdict are worth at 1×. */
  amounts: { right: number; wrong: number };
  onVerdict: (correct: boolean, multiplier: number) => void;
}) {
  const { t } = useTranslation();
  const [step, setStep] = useState(NEUTRAL_STEP);
  const multiplier = JUDGE_MULTIPLIERS[step] ?? 1;
  const points = withMultiplier(amounts, multiplier);

  return (
    <div className="flex flex-col gap-2">
      {who ? (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-semibold">{who}</span>
          <span className={said ? 'break-words text-fg' : 'text-fg-muted text-sm'}>
            {said
              ? `«${said}»`
              : said === null
                ? t('board.judge.noAnswer')
                : t('board.judge.aloud')}
          </span>
        </div>
      ) : null}
      <label className="flex items-center gap-2 text-fg-muted text-sm">
        <span className="sv-label">{t('board.judge.multiplier')}</span>
        <input
          type="range"
          className="sv-range min-w-0 flex-1"
          min={0}
          max={JUDGE_MULTIPLIERS.length - 1}
          step={1}
          value={step}
          aria-label={t('board.judge.multiplier')}
          onChange={(event) => setStep(Number(event.target.value))}
        />
        <span
          className={
            multiplier === 1
              ? 'w-10 text-right font-mono tabular-nums'
              : 'w-10 text-right font-bold font-mono text-accent tabular-nums'
          }
        >
          {multiplier}×
        </span>
      </label>
      <div className="flex gap-2">
        <Button variant="accept" size="lg" block onClick={() => onVerdict(true, multiplier)}>
          {t('board.judge.accept', { value: signed(points.right) })}
        </Button>
        <Button variant="reject" size="lg" block onClick={() => onVerdict(false, multiplier)}>
          {t('board.judge.reject', { value: signed(-points.wrong) })}
        </Button>
      </div>
    </div>
  );
}

import { JUDGE_MULTIPLIERS, type VerdictOutcome } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { signed } from '@/screens/game/feedLine';
import { withMultiplier } from '@/screens/game/verdictAmounts';

const NEUTRAL_STEP = JUDGE_MULTIPLIERS.indexOf(1);

/** A verdict button's own face: the word, and under it what it moves the score by. */
function VerdictLabel({ word, points }: { word: string; points: string }) {
  return (
    <span className="flex min-w-0 flex-col items-center leading-tight">
      <span className="max-w-full truncate">{word}</span>
      <span className="font-mono tabular-nums">{points}</span>
    </span>
  );
}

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
  onVerdict: (outcome: VerdictOutcome, multiplier: number) => void;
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
      {/* Three equal parts, the word over its points: a panel on a phone is narrow, and the
          longest verdict must never push another off the edge. A pass (D-87) counts neither
          way. */}
      <div className="flex gap-2">
        <Button
          variant="accept"
          size="lg"
          className="min-w-0 flex-1 basis-0 px-2"
          onClick={() => onVerdict('right', multiplier)}
        >
          <VerdictLabel word={t('board.judge.accept')} points={signed(points.right)} />
        </Button>
        <Button
          variant="secondary"
          size="lg"
          className="min-w-0 flex-1 basis-0 px-2"
          onClick={() => onVerdict('pass', multiplier)}
        >
          <VerdictLabel word={t('board.judge.pass')} points={signed(0)} />
        </Button>
        <Button
          variant="reject"
          size="lg"
          className="min-w-0 flex-1 basis-0 px-2"
          onClick={() => onVerdict('wrong', multiplier)}
        >
          <VerdictLabel word={t('board.judge.reject')} points={signed(-points.wrong)} />
        </Button>
      </div>
    </div>
  );
}

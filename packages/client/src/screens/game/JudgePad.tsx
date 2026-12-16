import type { JudgeMultiplier, VerdictOutcome } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { MultiplierChoice } from '@/screens/game/MultiplierChoice';
import { signed } from '@/screens/game/scoreText';
import { withMultiplier } from '@/screens/game/verdictAmounts';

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
 *  they answered aloud), a multiplier for half-answers and bonuses (0.5×, 1× by default,
 *  2×), and the two verdicts, each printing the points it will actually move so the
 *  host never does the arithmetic. Mount it with a `key` per answer: the multiplier starts
 *  back at 1× for every new one. */
export function JudgePad({
  who,
  said,
  amounts,
  onVerdict,
  onWrongAndClose,
}: {
  who?: string;
  /** What they typed; `null` when they typed nothing in time; absent for an answer given
   *  aloud. */
  said?: string | null;
  /** What a right and a wrong verdict are worth at 1×. */
  amounts: { right: number; wrong: number };
  onVerdict: (outcome: VerdictOutcome, multiplier: number) => void;
  /** A wrong verdict that also ends the question, the answer shown, nobody else let in — for
   *  a question one wrong guess gives away. Absent where every seat answers at once. */
  onWrongAndClose?: (multiplier: number) => void;
}) {
  const { t } = useTranslation();
  const [multiplier, setMultiplier] = useState<JudgeMultiplier>(1);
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
      <MultiplierChoice value={multiplier} onChange={setMultiplier} />
      {/* Three equal parts, the word over its points: a panel on a phone is narrow, and the
          longest verdict must never push another off the edge. A pass (D-87) counts neither
          way. */}
      <div className="flex gap-2">
        <Button
          variant="accept"
          size="lg"
          shortcut="right"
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
          shortcut="wrong"
          className="min-w-0 flex-1 basis-0 px-2"
          onClick={() => onVerdict('wrong', multiplier)}
        >
          <VerdictLabel word={t('board.judge.reject')} points={signed(-points.wrong)} />
        </Button>
      </div>
      {onWrongAndClose ? (
        <button
          type="button"
          onClick={() => onWrongAndClose(multiplier)}
          className="cursor-pointer self-center px-2 py-1 text-red-300 text-sm underline-offset-2 hover:underline"
        >
          {t('board.judge.rejectAndClose')}
        </button>
      ) : null}
    </div>
  );
}

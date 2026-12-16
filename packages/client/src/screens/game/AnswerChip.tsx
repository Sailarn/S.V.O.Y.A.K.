import type { VerdictOutcome } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { signed } from '@/screens/game/scoreText';
import type { SeatAnswer } from '@/screens/game/seatAnswers';

const OUTCOME_ICONS: Record<VerdictOutcome, IconName> = {
  right: 'check',
  wrong: 'x',
  pass: 'hand',
};

/** A seat's answer to the open question, on its card (D-72): the verdict and the points it
 *  moved, and what it typed once the table may see it — or only that it has answered. */
export function AnswerChip({ answer }: { answer: SeatAnswer }) {
  const { t } = useTranslation();
  const { verdict, text } = answer;

  return (
    <span
      className={cn(
        'flex w-full min-w-0 flex-col items-center rounded-sm px-1 py-0.5 text-center text-xs',
        verdict?.outcome === 'right' && 'bg-[#35D07E1F] text-green-300',
        verdict?.outcome === 'wrong' && 'bg-[#F2445C1F] text-red-300',
        (!verdict || verdict.outcome === 'pass') && 'bg-white/6 text-fg-secondary',
      )}
    >
      {verdict ? (
        <span className="flex items-center gap-1 font-bold tabular-nums">
          <Icon name={OUTCOME_ICONS[verdict.outcome]} size={11} />
          {signed(verdict.delta)}
        </span>
      ) : null}
      {text ? (
        <span className="w-full truncate" title={text}>
          «{text}»
        </span>
      ) : text === null ? (
        <span>{t('board.write.answered')}</span>
      ) : null}
    </span>
  );
}

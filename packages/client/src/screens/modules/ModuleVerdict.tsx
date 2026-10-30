import type { JudgeMultiplier } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { MultiplierChoice } from '@/screens/game/MultiplierChoice';
import type { ControlUser } from '@/screens/modules/ModuleControls';

/** The host's verdict on whoever answers a module's question: who it is and what they typed,
 *  the multiplier when the module offers it (0.5× / 1× / 2×, as on any question), ✓ and ✗.
 *  Mount it with a `key` per answer: the multiplier starts back at 1× for every new one. */
export function ModuleVerdict({
  answer,
  multiplied,
  onUse,
}: {
  /** Who answers, and what they typed; absent when the module names nobody. */
  answer: { who?: string; said?: string };
  /** Whether the module offers the multiplier. */
  multiplied: boolean;
  onUse: ControlUser;
}) {
  const { t } = useTranslation();
  const [multiplier, setMultiplier] = useState<JudgeMultiplier>(1);
  const { who, said } = answer;
  const chosen = multiplied ? { multiplier } : {};

  return (
    <>
      {who ? (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-semibold">{who}</span>
          <span className={said ? 'break-words text-fg' : 'text-fg-muted text-sm'}>
            {said ? `«${said}»` : t('board.judge.aloud')}
          </span>
        </div>
      ) : null}
      {multiplied ? <MultiplierChoice value={multiplier} onChange={setMultiplier} /> : null}
      <div className="flex gap-2">
        <Button
          variant="accept"
          icon="check"
          block
          onClick={() => onUse({ control: 'right', ...chosen })}
        >
          {t('board.judge.accept')}
        </Button>
        <Button
          variant="reject"
          icon="x"
          block
          onClick={() => onUse({ control: 'wrong', ...chosen })}
        >
          {t('board.judge.reject')}
        </Button>
      </div>
    </>
  );
}

import { JUDGE_MULTIPLIERS, type JudgeMultiplier } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

/** The verdict's multiplier as three buttons (D-139): half, as it stands, double — a tap, not
 *  a slide. Wherever a verdict is given or changed. */
export function MultiplierChoice({
  value,
  onChange,
}: {
  value: JudgeMultiplier;
  onChange: (multiplier: JudgeMultiplier) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-2">
      <span className="sv-label text-fg-muted">{t('board.judge.multiplier')}</span>
      <fieldset
        aria-label={t('board.judge.multiplier')}
        className="m-0 flex flex-1 gap-1 border-0 p-0"
      >
        {JUDGE_MULTIPLIERS.map((multiplier) => (
          <button
            key={multiplier}
            type="button"
            aria-pressed={value === multiplier}
            onClick={() => onChange(multiplier)}
            className={cn(
              'min-w-0 flex-1 cursor-pointer rounded-sm border px-1 py-1.5 font-mono text-sm tabular-nums',
              value === multiplier
                ? 'border-accent font-bold text-fg'
                : 'border-line-subtle text-fg-secondary hover:border-line-strong',
            )}
          >
            {multiplier}×
          </button>
        ))}
      </fieldset>
    </div>
  );
}

/** A multiplier the buttons offer, or 1× for one they don't (a verdict from before D-139). */
export function offeredMultiplier(multiplier: number): JudgeMultiplier {
  return JUDGE_MULTIPLIERS.find((offered) => offered === multiplier) ?? 1;
}

import { type FeedDetail, type JudgeMultiplier, verdictDelta } from '@svoyak/protocol';
import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { useEscapeKey } from '@/lib/useEscapeKey';
import { MultiplierChoice } from '@/screens/game/MultiplierChoice';
import { signed } from '@/screens/game/scoreText';
import type { VerdictChanging } from '@/screens/game/VerdictInfo';

type Unscored = Extract<FeedDetail, { kind: 'unscored' }>;
type AwardOutcome = 'right' | 'wrong';

const OUTCOME_LABELS: Record<AwardOutcome, string> = {
  right: 'board.judge.accept',
  wrong: 'board.judge.reject',
};

/** A choice among a few, as a row of buttons with the chosen one outlined. */
function Choice<T extends string | number>({
  options,
  value,
  label,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T | null;
  label: string;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset aria-label={label} className="m-0 flex flex-wrap gap-1 border-0 p-0">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'min-w-0 flex-1 cursor-pointer truncate rounded-sm border px-2 py-1.5 text-sm',
            value === option.value
              ? 'border-accent text-fg'
              : 'border-line-subtle text-fg-secondary hover:border-line-strong',
          )}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
}

/** The host's «Зарахувати…» on a question nobody scored on: to whom, right or wrong, at a
 *  multiplier, with what it will move their score by — the same rule the server applies.
 *  Opens as a small card in the middle of the screen, like a verdict's own card. */
export function AwardInfo({
  entryId,
  unscored,
  changing,
}: {
  entryId: string;
  unscored: Unscored;
  changing: VerdictChanging;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [seat, setSeat] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<AwardOutcome>('right');
  const [multiplier, setMultiplier] = useState<JudgeMultiplier>(1);
  const close = useCallback(() => setOpen(false), []);
  useEscapeKey(close);

  const delta = verdictDelta({ penalty: changing.penalty }, unscored.questionKind, {
    outcome,
    price: unscored.price,
    multiplier,
  });

  return (
    <>
      <button
        type="button"
        aria-label={t('feed.unscored.award')}
        title={t('feed.unscored.award')}
        onClick={() => setOpen(true)}
        className="flex size-5 cursor-pointer items-center justify-center rounded-full text-fg-muted hover:bg-white/8 hover:text-fg"
      >
        <Icon name="pencil" size={12} />
      </button>
      {open
        ? createPortal(
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <button
                type="button"
                aria-label={t('inspector.close')}
                className="absolute inset-0 cursor-default bg-(--scrim)"
                onClick={close}
              />
              <div
                role="dialog"
                className="relative flex w-full max-w-80 flex-col gap-2 rounded-md border border-line bg-surface-2 p-3 text-fg-secondary text-sm shadow-2"
              >
                <span className="font-semibold text-fg">
                  {unscored.theme} · {unscored.price}
                </span>
                <span className="sv-label">{t('feed.unscored.who')}</span>
                <Choice
                  label={t('feed.unscored.who')}
                  options={changing.seats.map((each) => ({ value: each.seat, label: each.name }))}
                  value={seat}
                  onChange={setSeat}
                />
                <Choice
                  label={t('feed.info.change')}
                  options={(['right', 'wrong'] as const).map((each) => ({
                    value: each,
                    label: t(OUTCOME_LABELS[each]),
                  }))}
                  value={outcome}
                  onChange={setOutcome}
                />
                <MultiplierChoice value={multiplier} onChange={setMultiplier} />
                <span className="font-mono tabular-nums">{signed(delta)}</span>
                <Button
                  variant="primary"
                  size="sm"
                  block
                  disabled={seat === null}
                  onClick={() => {
                    if (seat === null) return;
                    changing.onAward({ entryId, seat, outcome, multiplier });
                    close();
                  }}
                >
                  {t('feed.unscored.apply')}
                </Button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

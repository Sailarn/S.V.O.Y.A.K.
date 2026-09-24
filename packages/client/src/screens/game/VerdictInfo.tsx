import {
  type FeedDetail,
  JUDGE_MULTIPLIERS,
  VERDICT_OUTCOMES,
  type VerdictOutcome,
  verdictDelta,
} from '@svoyak/protocol';
import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { cn } from '@/lib/cn';
import { useEscapeKey } from '@/lib/useEscapeKey';
import { signed } from '@/screens/game/feedLine';

type Verdict = Extract<FeedDetail, { kind: 'verdict' }>;

/** What the host needs to change a verdict from its line (D-87): the room's penalty rule,
 *  for what a change would move, and the change itself. Absent for everyone else. */
export interface VerdictChanging {
  penalty: boolean;
  onChange: (entryId: string, outcome: VerdictOutcome, multiplier: number) => void;
}

/** The same short words the judging pad uses, in its order. */
const CHOICE_LABELS: Record<VerdictOutcome, string> = {
  right: 'board.judge.accept',
  pass: 'board.judge.pass',
  wrong: 'board.judge.reject',
};

/** The host setting a verdict again: right, pass or wrong, at a multiplier, with what that
 *  would now move the score by — the same rule the server applies (`verdictDelta`). */
function VerdictChanger({
  verdict,
  penalty,
  onApply,
}: {
  verdict: Verdict;
  penalty: boolean;
  onApply: (outcome: VerdictOutcome, multiplier: number) => void;
}) {
  const { t } = useTranslation();
  const [outcome, setOutcome] = useState(verdict.outcome);
  const [step, setStep] = useState(
    Math.max(0, (JUDGE_MULTIPLIERS as readonly number[]).indexOf(verdict.multiplier)),
  );
  const multiplier = JUDGE_MULTIPLIERS[step] ?? 1;
  const delta = verdictDelta({ penalty }, verdict.questionKind, {
    outcome,
    price: verdict.price,
    multiplier,
  });
  const unchanged = outcome === verdict.outcome && multiplier === verdict.multiplier;

  return (
    <span className="flex flex-col gap-1.5 border-line-subtle border-t pt-1.5">
      <span className="sv-label">{t('feed.info.change')}</span>
      <span className="flex gap-1">
        {VERDICT_OUTCOMES.map((choice) => (
          <button
            key={choice}
            type="button"
            aria-pressed={outcome === choice}
            onClick={() => setOutcome(choice)}
            className={cn(
              'min-w-0 flex-1 cursor-pointer truncate rounded-sm border px-1 py-1.5 text-xs',
              outcome === choice
                ? 'border-accent text-fg'
                : 'border-line-subtle text-fg-secondary hover:border-line-strong',
            )}
          >
            {t(CHOICE_LABELS[choice])}
          </button>
        ))}
      </span>
      <label className="flex items-center gap-2">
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
        <span className="w-9 text-right font-mono tabular-nums">{multiplier}×</span>
      </label>
      <span className="font-mono tabular-nums">
        {verdict.before} → {verdict.before + delta} ({signed(delta)})
      </span>
      <Button
        variant="primary"
        size="sm"
        block
        disabled={unchanged}
        onClick={() => onApply(outcome, multiplier)}
      >
        {t('feed.info.apply')}
      </Button>
    </span>
  );
}

/** The «i» behind a verdict line (handoff: ChatPanel — a score line stays one line, which
 *  question it came from sits behind an «i»): the question's theme and price, the verdict,
 *  and the score before and after — and, for the host, a way to change it (D-87). It opens
 *  as a small card in the middle of the screen, over a dimmed table: the feed scrolls and
 *  clips, and a card never is. A tap outside it, or Escape, closes it. */
export function VerdictInfo({
  entryId,
  verdict,
  changing,
}: {
  entryId: string;
  verdict: Verdict;
  changing?: VerdictChanging;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useEscapeKey(close);

  return (
    <>
      <button
        type="button"
        aria-label={t('feed.info.open')}
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex size-5 cursor-pointer items-center justify-center rounded-full text-fg-muted hover:bg-white/8 hover:text-fg"
      >
        <Icon name={changing ? 'pencil' : 'info'} size={12} />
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
                className="relative flex w-full max-w-72 flex-col gap-1 rounded-md border border-line bg-surface-2 p-3 text-fg-secondary text-sm shadow-2"
              >
                <span className="font-semibold text-fg">
                  {verdict.subject} · {verdict.theme} · {verdict.price}
                </span>
                <span>
                  {t(`feed.info.${verdict.outcome}`)}
                  {verdict.multiplier === 1
                    ? null
                    : ` · ${t('feed.info.multiplier', { multiplier: verdict.multiplier })}`}
                  {verdict.changed ? ` · ${t('feed.info.changed')}` : null}
                </span>
                <span className="font-mono tabular-nums">
                  {verdict.before} → {verdict.before + verdict.delta} ({signed(verdict.delta)})
                </span>
                {changing ? (
                  <VerdictChanger
                    // A fresh choice whenever the verdict itself has changed under it.
                    key={`${verdict.outcome}:${verdict.multiplier}`}
                    verdict={verdict}
                    penalty={changing.penalty}
                    onApply={(outcome, multiplier) => {
                      changing.onChange(entryId, outcome, multiplier);
                      close();
                    }}
                  />
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

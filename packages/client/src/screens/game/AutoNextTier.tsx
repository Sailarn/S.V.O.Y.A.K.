import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { useSecondsLeft } from '@/lib/useSecondsLeft';
import { PanelTier } from '@/screens/game/PanelTier';

/** What moves the stage on by itself: a clock (`until`, held at `heldAt` by a pause), or the
 *  media on screen ending. */
export type AutoNext = { until: number | null; heldAt: number | null } | 'media';

/** The host's «Далі» for something that also moves on by itself — the show's cards (D-74),
 *  a question's steps (D-80) — and, for the host only, when it will: the seconds left, or
 *  that it waits for the media to end. So the host always knows whether to press, and never
 *  skips what was about to come by itself. `children` sits under the button. */
export function AutoNextTier({
  auto,
  disabled,
  onNext,
  children,
}: {
  auto: AutoNext;
  /** The game is paused: nothing moves it on, the host's own «Далі» included. */
  disabled: boolean;
  onNext: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const clock = auto === 'media' ? { until: null, heldAt: null } : auto;
  const secondsLeft = useSecondsLeft(clock.until, clock.heldAt);
  const note =
    auto === 'media'
      ? t('autoNext.media')
      : secondsLeft === null
        ? null
        : t('autoNext.in', { seconds: secondsLeft });
  return (
    <PanelTier>
      {note ? <span className="text-fg-muted text-sm tabular-nums">{note}</span> : null}
      <Button
        variant="primary"
        size="xl"
        block
        iconEnd="arrow-right"
        shortcut="next"
        disabled={disabled}
        onClick={onNext}
      >
        {t('board.next')}
      </Button>
      {children}
    </PanelTier>
  );
}

import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { useSecondsLeft } from '@/lib/useSecondsLeft';
import { PanelTier } from '@/screens/game/PanelTier';

/** The show's «Далі» (D-74). A timed card moves on by itself, and only the host sees when:
 *  the seconds it has left, so they know whether to hurry it. */
export function ShowTier({
  until,
  heldAt,
  onAdvanceShow,
}: {
  until: number | null;
  heldAt: number | null;
  onAdvanceShow: () => void;
}) {
  const { t } = useTranslation();
  const secondsLeft = useSecondsLeft(until, heldAt);
  return (
    <PanelTier>
      {secondsLeft === null ? null : (
        <span className="text-fg-muted text-sm tabular-nums">
          {t('show.movesOnIn', { seconds: secondsLeft })}
        </span>
      )}
      <Button variant="primary" size="xl" block iconEnd="arrow-right" onClick={onAdvanceShow}>
        {t('board.next')}
      </Button>
    </PanelTier>
  );
}

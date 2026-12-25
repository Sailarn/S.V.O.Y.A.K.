import type { OpenQuestion } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { HoldButton } from '@/components/core/HoldButton';
import { Icon } from '@/components/core/Icon';
import { useServerTimeReached } from '@/lib/useServerTimeReached';
import { serverNow } from '@/net/connection';
import { PanelTier } from '@/screens/game/PanelTier';

/** The host's «Next» where it ends the question while somebody is still in it (D-241): the
 *  same button in the same place, outlined in gold and held. */
export function HeldNext({ disabled, onNext }: { disabled: boolean; onNext: () => void }) {
  const { t } = useTranslation();
  return (
    <HoldButton
      size="xl"
      block
      disabled={disabled}
      shortcut="next"
      title={t('hold.toAnswer')}
      onHeld={onNext}
    >
      <span className="inline-flex items-center gap-2">
        {t('board.next')}
        <Icon name="arrow-right" size={18} />
      </span>
    </HoldButton>
  );
}

/** Waiting for somebody to press: «Next» shows the answer — held while they still can, a plain
 *  click once the time to press is up. */
export function ArmedTier({
  until,
  disabled,
  onNext,
}: {
  /** When the time to press runs out; null while it stands still. */
  until: number | null;
  /** The game is paused: nothing moves it on. */
  disabled: boolean;
  onNext: () => void;
}) {
  const { t } = useTranslation();
  useServerTimeReached(until);
  const timeUp = until !== null && serverNow() >= until && !disabled;

  return (
    <PanelTier>
      {timeUp ? (
        <Button
          variant="primary"
          size="xl"
          block
          iconEnd="arrow-right"
          shortcut="next"
          onClick={onNext}
        >
          {t('board.next')}
        </Button>
      ) : (
        <HeldNext disabled={disabled} onNext={onNext} />
      )}
    </PanelTier>
  );
}

/** While the table acts on the stage. An auction and everyone's stakes: the host may stop
 *  waiting for the bids and stakes still to come (D-236). A cat being handed over or priced:
 *  only the way out of the question. */
export function WaitingTier({
  open,
  disabled,
  onSkip,
  onNext,
}: {
  open: OpenQuestion;
  disabled: boolean;
  onSkip: () => void;
  onNext: () => void;
}) {
  const { t } = useTranslation();
  const skippable = open.kind === 'stake' || open.kind === 'stakeAll';

  return (
    <PanelTier>
      {skippable ? (
        <HoldButton size="xl" block disabled={disabled} shortcut="next" onHeld={onSkip}>
          {t('board.skipWaiting')}
        </HoldButton>
      ) : (
        <HeldNext disabled={disabled} onNext={onNext} />
      )}
    </PanelTier>
  );
}

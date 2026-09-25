import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';

/** The host's own reminder of the pause (D-96): a tag over the stage, not a cover — the
 *  host still sees the board and the question, to fix what needs fixing while it stands. */
export function HostPauseTag() {
  const { t } = useTranslation();
  return (
    <div className="pointer-events-none absolute inset-x-0 top-2 z-20 flex justify-center">
      <span className="flex items-center gap-1.5 rounded-full border border-line bg-surface-3 px-3 py-1 font-semibold text-sm shadow-2">
        <Icon name="pause" size={14} />
        {t('pauseScreen.hostTag')}
      </span>
    </div>
  );
}

/** The whole table under a blur while the game is paused, for everyone at it but the host
 *  (D-76, D-96): the word itself, large, and why — the host paused it, or whose dropping
 *  off did. */
export function PauseOverlay({ pausedFor }: { pausedFor: string | null }) {
  const { t } = useTranslation();
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-md bg-(--scrim) p-4 text-center backdrop-blur-[10px]">
      <Icon name="pause" size={40} />
      <span className="font-bold font-display text-far-2xl uppercase leading-none tracking-display">
        {t('pauseScreen.title')}
      </span>
      <span className="text-far-sm text-fg-secondary">
        {pausedFor === null
          ? t('pauseScreen.byHost')
          : t('pauseScreen.playerLeft', { name: pausedFor })}
      </span>
    </div>
  );
}

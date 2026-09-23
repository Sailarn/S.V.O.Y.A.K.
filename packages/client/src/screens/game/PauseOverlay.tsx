import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';

/** The whole table under a blur while the game is paused, for everyone at it (D-76): the
 *  word itself, large, and why — the host paused it, or whose dropping off did. */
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

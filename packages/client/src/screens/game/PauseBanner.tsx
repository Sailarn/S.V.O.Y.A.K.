import { ServiceMode } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { useServiceState } from '@/lib/useServiceState';
import { StatusBanner } from '@/screens/game/StatusBanner';

/** The pause, for everyone at the table (D-76, D-96, D-152): a yellow banner over the top of
 *  the stage — the word, and why: the host paused it, or whose dropping off did. The host's
 *  own says what it means for the players instead. */
export function PauseBanner({ pausedFor, isHost }: { pausedFor: string | null; isHost: boolean }) {
  const { t } = useTranslation();
  const service = useServiceState();
  const reason =
    service.mode === ServiceMode.paused
      ? t('pauseScreen.byServer')
      : pausedFor === null
        ? t('pauseScreen.byHost')
        : t('pauseScreen.playerLeft', { name: pausedFor });
  const detail = isHost ? t('pauseScreen.hostTag') : reason;
  return <StatusBanner tone="pause" icon="pause" title={t('pauseScreen.title')} detail={detail} />;
}

import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { useLayout } from '@/lib/useLayout';
import { useConnection } from '@/state/connection';

/** Server status, in the corner of every pre-game screen. While the first connection is
 *  still being made there is nothing to report, so nothing is shown — a badge that
 *  flashes "offline" on every load teaches people to ignore it. */
export function ConnectionBadge() {
  const { t } = useTranslation();
  const status = useConnection((state) => state.status);
  const phone = useLayout() === 'phone';

  if (status === 'connecting') return null;
  const offline = status === 'offline';

  if (phone) {
    return (
      <Badge
        tone={offline ? 'reject' : 'accept'}
        dot={!offline}
        live={offline}
        className="h-5 px-1.5"
        aria-label={offline ? t('status.offline') : t('status.online')}
      />
    );
  }

  return offline ? (
    <Badge tone="reject" live>
      {t('status.offline')}
    </Badge>
  ) : (
    <Badge tone="accept">{t('status.online')}</Badge>
  );
}

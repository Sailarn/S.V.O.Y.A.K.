import type { JoinRefusedReason } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { serverNow } from '@/net/connection';

const SECOND_MS = 1000;

/** `2:15` — how long until the moment, in whole seconds, never below zero. */
export function countdownText(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / SECOND_MS));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Why a join was turned away. A full room whose away seat is about to be freed (D-107)
 *  counts down to it instead, so whoever is waiting knows to wait. */
export function JoinRefusal({
  reason,
  freesAt,
}: {
  reason: JoinRefusedReason;
  freesAt: number | null;
}) {
  const { t } = useTranslation();
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    if (freesAt === null) return;
    const tick = window.setInterval(() => setNow(serverNow()), SECOND_MS);
    return () => window.clearInterval(tick);
  }, [freesAt]);

  if (reason === 'room_full' && freesAt !== null) {
    const left = freesAt - now;
    return (
      <p className="text-amber-300 text-sm">
        {left > 0 ? t('join.seatFreesIn', { time: countdownText(left) }) : t('join.seatFreesNow')}
      </p>
    );
  }
  return <p className="text-red-300 text-sm">{t(`join.refused.${reason}`)}</p>;
}

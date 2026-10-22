import type { JoinRefusedReason } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';

/** Why a join was turned away. */
export function JoinRefusal({ reason }: { reason: JoinRefusedReason }) {
  const { t } = useTranslation();
  return <p className="text-red-300 text-sm">{t(`join.refused.${reason}`)}</p>;
}

import type { RoomView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { PanelTier } from '@/screens/game/PanelTier';

/** The host's way to let everyone go back to the open question's earlier slides (D-194): a
 *  question whose first slide holds what the last one asks about. There only while the
 *  question is live and past its first step, until the host has let them. */
export function LookBackTier({ room, onOpen }: { room: RoomView; onOpen: () => void }) {
  const { t } = useTranslation();
  const open = room.game?.open;
  if (!open || open.module || open.reveal || open.announcing || open.step === 0) return null;
  if (open.lookBack) {
    return (
      <PanelTier>
        <span className="text-center text-fg-muted text-sm">{t('board.lookBack.opened')}</span>
      </PanelTier>
    );
  }
  return (
    <PanelTier>
      <Button variant="secondary" size="sm" icon="chevron-left" block onClick={onOpen}>
        {t('board.lookBack.open')}
      </Button>
    </PanelTier>
  );
}

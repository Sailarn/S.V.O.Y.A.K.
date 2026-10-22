import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Badge } from '@/components/core/Badge';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { roomRoute } from '@/routes';
import { useContinueOffer } from '@/state/continue';
import { useRoom } from '@/state/room';
import { rememberedRoom } from '@/state/roomMemory';

/** The way back into the game this browser was last in, while it is being played: the room
 *  is still there and playing, or the card is not (D-41). The rest of the games this browser
 *  was in are listed under the menu (D-166). */
export function ContinueCard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { offer, forget } = useContinueOffer();
  const join = useRoom((state) => state.join);

  // Only a game being played is worth going back to from the menu.
  if (offer?.stage !== 'playing') return null;

  return (
    <section className="flex w-full flex-col gap-2 rounded-lg border border-line-subtle bg-surface-1 p-3 desk:max-w-190 phone:max-w-100">
      <div className="flex items-center gap-2">
        <span className="sv-label flex-1">{t('continue.title')}</span>
        <Badge tone="warn">{t('join.playing')}</Badge>
        <span className="text-xs text-fg-muted tabular-nums">
          {offer.players}/{offer.seats}
        </span>
        <IconButton
          icon="x"
          label={t('continue.forget')}
          variant="quiet"
          size="sm"
          onClick={forget}
        />
      </div>

      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{offer.name}</span>
          <span className="block truncate text-xs text-fg-muted">{offer.packName}</span>
        </span>
        <Button
          variant="primary"
          icon="arrow-right"
          onClick={() => {
            // Someone who walked out goes back as who they were (D-177); the room asks only
            // if that role is taken by now.
            const memory = rememberedRoom(offer.roomId);
            if (!offer.returning && memory) join({ roomId: offer.roomId, role: memory.role });
            void navigate(roomRoute(offer.roomId));
          }}
        >
          {t('continue.action')}
        </Button>
      </div>
    </section>
  );
}

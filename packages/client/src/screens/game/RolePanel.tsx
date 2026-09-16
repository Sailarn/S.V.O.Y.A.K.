import type { Role, RoomView } from '@svoyak/protocol';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { useCopy } from '@/lib/useCopy';
import { roomRoute } from '@/routes';

function Tier({ children }: { children: ReactNode }) {
  return (
    <section className="flex shrink-0 flex-col gap-2 rounded-md border border-line-subtle bg-surface-1 px-3 py-2">
      {children}
    </section>
  );
}

/** What the host can do before the first question: start, invite, look inside the pack,
 *  and close the game. Everything else arrives with the engine. */
function HostControls({
  room,
  ready,
  onStart,
  onRemove,
  onOpenPack,
}: {
  room: RoomView;
  ready: number;
  onStart: () => void;
  onRemove: () => void;
  onOpenPack: () => void;
}) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <Tier>
        <Button variant="accept" size="xl" block icon="play" onClick={onStart}>
          {t('lobby.start')}
        </Button>
        <span className="text-center text-sm text-fg-muted">
          {t('lobby.readyCount', { ready, players: room.seatCount })}
        </span>
      </Tier>

      <Tier>
        <span className="sv-label">{t('lobby.beforeStart')}</span>
        <div className="flex flex-wrap gap-1">
          <IconButton
            icon="eye"
            label={t('inspector.open')}
            reveal
            hintSide="up"
            onClick={onOpenPack}
          />
          <IconButton
            icon={copied === 'link' ? 'check' : 'user-plus'}
            label={copied === 'link' ? t('lobby.copied') : t('lobby.invite')}
            reveal
            hintSide="up"
            onClick={() => copy('link', `${window.location.origin}${roomRoute(room.roomId)}`)}
          />
          {confirming ? (
            <>
              <Button variant="danger" size="sm" icon="x" onClick={onRemove}>
                {t('lobby.removeYes')}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                {t('lobby.removeNo')}
              </Button>
            </>
          ) : (
            <IconButton
              icon="x"
              label={t('lobby.remove')}
              variant="danger"
              reveal
              hintSide="up"
              onClick={() => setConfirming(true)}
            />
          )}
        </div>
        {confirming ? <span className="text-sm text-red-300">{t('lobby.removeSure')}</span> : null}
      </Tier>
    </>
  );
}

/** The one thing a player controls before the start. Their name, seat and score are in the
 *  strip a few pixels below — saying it twice is saying nothing. */
function PlayerControls({
  room,
  seat,
  onReady,
}: {
  room: RoomView;
  seat: number | null;
  onReady: (ready: boolean) => void;
}) {
  const { t } = useTranslation();
  const ready = room.seats.find((entry) => entry.seat === seat)?.ready ?? false;

  return (
    <Button
      variant={ready ? 'secondary' : 'accept'}
      size="xl"
      block
      icon="check"
      onClick={() => onReady(!ready)}
    >
      {ready ? t('lobby.notReady') : t('lobby.imReady')}
    </Button>
  );
}

/** The side panel: the controls of whoever is looking, and the chat under them. It is the
 *  same panel in every role — only its top changes. */
export function RolePanel({
  room,
  role,
  seat,
  ready,
  onStart,
  onRemove,
  onOpenPack,
  onReady,
  children,
}: {
  room: RoomView;
  role: Role;
  seat: number | null;
  ready: number;
  onStart: () => void;
  onRemove: () => void;
  onOpenPack: () => void;
  onReady: (ready: boolean) => void;
  children: ReactNode;
}) {
  return (
    <>
      {role === 'host' ? (
        <HostControls
          room={room}
          ready={ready}
          onStart={onStart}
          onRemove={onRemove}
          onOpenPack={onOpenPack}
        />
      ) : null}
      {role === 'player' ? <PlayerControls room={room} seat={seat} onReady={onReady} /> : null}
      {children}
    </>
  );
}

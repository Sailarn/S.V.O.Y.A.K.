import type { Role, RoomView } from '@svoyak/protocol';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { type HostActions, HostControls } from '@/screens/game/HostControls';

/** The one thing a player controls before the start, and again while a round's results are
 *  up (D-92): saying they are ready. Their name, seat and score are in the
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
  onReady,
  hostActions,
  children,
}: {
  room: RoomView;
  role: Role;
  seat: number | null;
  ready: number;
  onReady: (ready: boolean) => void;
  hostActions: HostActions;
  children: ReactNode;
}) {
  return (
    <>
      {role === 'host' ? <HostControls room={room} ready={ready} actions={hostActions} /> : null}
      {role === 'player' && (!room.game || room.game.show?.step === 'roundEnd') ? (
        <PlayerControls room={room} seat={seat} onReady={onReady} />
      ) : null}
      {children}
    </>
  );
}

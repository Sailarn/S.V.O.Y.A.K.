import type { RoomView, SeatView } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/core/Avatar';
import { Badge } from '@/components/core/Badge';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { cn } from '@/lib/cn';
import { useIndexable } from '@/lib/useIndexable';
import { ScreenTools } from '@/screens/parts/ScreenTools';

import { useRoom } from '@/state/room';

function Seat({
  seat,
  empty,
  onKick,
}: {
  seat?: SeatView;
  empty: number;
  onKick?: (seat: number) => void;
}) {
  const { t } = useTranslation();

  if (!seat) {
    return (
      <div className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line bg-surface-1/40 p-3 text-fg-muted">
        <Icon name="user" size={20} />
        <span className="text-xs">{t('lobby.emptySeat', { seat: empty })}</span>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex min-h-20 flex-col items-center gap-1 rounded-lg border border-line-subtle bg-surface-1 p-3',
        seat.away && 'opacity-50',
      )}
    >
      <Avatar src={seat.pic} alt={seat.name} size="md" shape="circle" />
      <span className="max-w-full truncate text-sm font-semibold">{seat.name}</span>
      {seat.boundName ? (
        <span className="max-w-full truncate text-xs text-fg-muted line-through">
          {seat.boundName}
        </span>
      ) : null}
      {seat.away ? <Badge tone="offline">{t('lobby.away')}</Badge> : null}
      {onKick ? (
        <IconButton
          icon="x"
          label={t('lobby.kick', { name: seat.name })}
          variant="danger"
          size="sm"
          reveal
          hintSide="up"
          onClick={() => onKick(seat.seat)}
        />
      ) : null}
    </div>
  );
}

/** Where everyone waits: who is here, which seats are free, and the code to read out.
 *  Nothing starts until the host says so (D-30). */
export function LobbyScreen({
  room,
  onLeave,
  onOpenPack,
}: {
  room: RoomView;
  onLeave: () => void;
  onOpenPack: (packId: string) => void;
}) {
  const { t } = useTranslation();
  const role = useRoom((state) => state.role);
  const start = useRoom((state) => state.start);
  const removeRoom = useRoom((state) => state.removeRoom);
  const kick = useRoom((state) => state.kick);
  const mySeat = useRoom((state) => state.seat);
  const [confirming, setConfirming] = useState(false);
  useIndexable(false);

  const isHost = role === 'host';

  useEffect(() => {
    document.title = `${room.name} · S.V.O.Y.A.K`;
    return () => {
      document.title = 'S.V.O.Y.A.K';
    };
  }, [room.name]);

  // Every seat is shown, taken or not, so the room's size is obvious at a glance.
  const taken = new Map(room.seats.map((seat) => [seat.seat, seat]));
  const allSeats = Array.from({ length: room.seatCount }, (_, index) => index + 1);

  return (
    <Screen>
      <ScreenBar>
        <IconButton
          icon="arrow-left"
          label={t('lobby.leave')}
          variant="quiet"
          size="sm"
          className="phone:size-10"
          onClick={onLeave}
        />
        <Wordmark>{room.name}</Wordmark>
        <BarSpacer />
        <ScreenTools />
        <Badge tone="accent">{t('lobby.pin', { pin: room.pin })}</Badge>
      </ScreenBar>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <section className="flex flex-col gap-2">
          <span className="sv-label">{t('lobby.players')}</span>
          <div className="grid gap-2 desk:grid-cols-4 phone:grid-cols-2">
            {allSeats.map((number) => (
              <Seat
                key={number}
                seat={taken.get(number)}
                empty={number}
                {...(isHost ? { onKick: kick } : {})}
              />
            ))}
          </div>
        </section>

        <section className="flex flex-wrap items-center gap-3">
          <span className="sv-label">{t('lobby.host')}</span>
          {room.host ? (
            <span className="flex items-center gap-2 text-sm">
              <Avatar
                src={room.host.pic}
                alt={room.host.name}
                size="sm"
                shape="circle"
                tone="host"
              />
              {room.host.name}
            </span>
          ) : (
            <span className="text-sm text-amber-300">{t('lobby.noHost')}</span>
          )}
          {room.watchers > 0 ? (
            <Badge tone="neutral">{t('lobby.watchers', { count: room.watchers })}</Badge>
          ) : null}
        </section>

        <section className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-fg-muted">{room.packName}</span>
          {/* The pack holds every answer, so only the host looks inside it. */}
          {isHost ? (
            <Button size="sm" icon="keyboard" onClick={() => onOpenPack(room.packId)}>
              {t('inspector.open')}
            </Button>
          ) : null}
        </section>

        {mySeat !== null ? (
          <p className="text-sm text-fg-muted">{t('lobby.yourSeat', { seat: mySeat })}</p>
        ) : null}

        {isHost ? (
          <section className="flex flex-wrap items-center gap-2">
            {confirming ? (
              <>
                <span className="text-sm text-red-300">{t('lobby.removeSure')}</span>
                <Button variant="danger" size="sm" icon="x" onClick={removeRoom}>
                  {t('lobby.removeYes')}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                  {t('lobby.removeNo')}
                </Button>
              </>
            ) : (
              <Button variant="danger" size="sm" icon="x" onClick={() => setConfirming(true)}>
                {t('lobby.remove')}
              </Button>
            )}
          </section>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-line-subtle bg-[color-mix(in_oklab,var(--bg-sunken)_40%,transparent)] px-4 py-3">
        <span className="text-sm text-fg-muted">
          {role === 'host' ? t('lobby.hostStarts') : t('lobby.waitingForHost')}
        </span>
        <BarSpacer />
        {role === 'host' ? (
          <Button variant="primary" size="lg" icon="check" onClick={start}>
            {t('lobby.start')}
          </Button>
        ) : null}
      </div>
    </Screen>
  );
}

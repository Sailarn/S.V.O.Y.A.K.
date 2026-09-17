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

function StartTier({
  room,
  ready,
  onStart,
}: {
  room: RoomView;
  ready: number;
  onStart: () => void;
}) {
  const { t } = useTranslation();

  return (
    <Tier>
      <Button variant="accept" size="xl" block icon="play" onClick={onStart}>
        {t('lobby.start')}
      </Button>
      <span className="text-center text-sm text-fg-muted">
        {t('lobby.readyCount', { ready, players: room.seatCount })}
      </span>
    </Tier>
  );
}

/** Drives the open question through its stages, one host press at a time (D-30): arm the
 *  buzzers, judge whoever the race gave the floor to, then move on. Sits in the exact spot
 *  "Start the game" occupies before play begins — the host's one primary action, whatever
 *  it currently is. Nothing here while the board itself is showing: picking a cell happens
 *  by touching the board, not a button in this panel. */
function GameFlowTier({
  room,
  onArmBuzzers,
  onJudge,
  onContinue,
}: {
  room: RoomView;
  onArmBuzzers: () => void;
  onJudge: (correct: boolean) => void;
  onContinue: () => void;
}) {
  const { t } = useTranslation();
  const open = room.game?.open;
  if (!open) return null;

  if (open.reveal) {
    return (
      <Tier>
        <Button variant="primary" size="xl" block iconEnd="arrow-right" onClick={onContinue}>
          {t('board.next')}
        </Button>
      </Tier>
    );
  }

  if (open.race?.winnerSeat != null) {
    const price =
      room.game?.rounds[room.game.roundIndex]?.themes[open.themeIndex]?.questions[
        open.questionIndex
      ]?.price ?? 0;
    return (
      <Tier>
        <div className="flex gap-2">
          <Button variant="accept" size="lg" block onClick={() => onJudge(true)}>
            {t('board.judge.accept', { value: `+${price}` })}
          </Button>
          <Button variant="reject" size="lg" block onClick={() => onJudge(false)}>
            {t('board.judge.reject', { value: room.rules.penalty ? `−${price}` : '0' })}
          </Button>
        </div>
      </Tier>
    );
  }

  if (!open.race) {
    return (
      <Tier>
        <Button variant="primary" size="xl" block iconEnd="arrow-right" onClick={onArmBuzzers}>
          {t('board.next')}
        </Button>
      </Tier>
    );
  }

  return null;
}

/** What the host can do: start the game (or, once it has, drive the open question forward),
 *  invite, look inside the pack, and close the game. */
function HostControls({
  room,
  ready,
  onStart,
  onRemove,
  onOpenPack,
  onArmBuzzers,
  onJudge,
  onContinue,
}: {
  room: RoomView;
  ready: number;
  onStart: () => void;
  onRemove: () => void;
  onOpenPack: () => void;
  onArmBuzzers: () => void;
  onJudge: (correct: boolean) => void;
  onContinue: () => void;
}) {
  const { t } = useTranslation();
  const { copied, copy } = useCopy();
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      {room.game ? (
        <GameFlowTier
          room={room}
          onArmBuzzers={onArmBuzzers}
          onJudge={onJudge}
          onContinue={onContinue}
        />
      ) : (
        <StartTier room={room} ready={ready} onStart={onStart} />
      )}

      <Tier>
        <span className="sv-label">{t('lobby.roomTools')}</span>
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
  onArmBuzzers,
  onJudge,
  onContinue,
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
  onArmBuzzers: () => void;
  onJudge: (correct: boolean) => void;
  onContinue: () => void;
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
          onArmBuzzers={onArmBuzzers}
          onJudge={onJudge}
          onContinue={onContinue}
        />
      ) : null}
      {role === 'player' && !room.game ? (
        <PlayerControls room={room} seat={seat} onReady={onReady} />
      ) : null}
      {children}
    </>
  );
}

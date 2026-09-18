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

/** A `forAll` question's own judging: everyone answered at once, so there is no single
 *  floor to hand a verdict to — the host works through whoever is still `pending`, one seat
 *  at a time, and the question reveals itself once the list empties (`judgeSeatAnswer`,
 *  `docs/12-question-engine.md`). */
function ForAllJudgeTier({
  seats,
  pending,
  onJudgeSeat,
}: {
  seats: RoomView['seats'];
  pending: number[];
  onJudgeSeat: (seat: number, correct: boolean) => void;
}) {
  const { t } = useTranslation();
  const rows = seats.filter((seat) => pending.includes(seat.seat));

  return (
    <Tier>
      <span className="sv-label">{t('board.forAll.judging')}</span>
      <div className="flex flex-col gap-1">
        {rows.map((seat) => (
          <div key={seat.seat} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate font-semibold text-sm">{seat.name}</span>
            <IconButton
              icon="check"
              label={t('board.forAll.correct', { name: seat.name })}
              variant="solid"
              size="sm"
              onClick={() => onJudgeSeat(seat.seat, true)}
            />
            <IconButton
              icon="x"
              label={t('board.forAll.wrong', { name: seat.name })}
              variant="danger"
              size="sm"
              onClick={() => onJudgeSeat(seat.seat, false)}
            />
          </div>
        ))}
      </div>
    </Tier>
  );
}

/** Drives the open question through its stages, one host press at a time (D-30): arm the
 *  buzzers, judge whoever the race gave the floor to, then move on. Sits in the exact spot
 *  "Start the game" occupies before play begins — the host's one primary action, whatever
 *  it currently is. Nothing here while the board itself is showing: picking a cell happens
 *  by touching the board, not a button in this panel.
 *
 *  "Далі" is the one label that means "move this question along" everywhere it appears —
 *  arm the buzzers, give up on a question nobody has answered yet, or move on once it is
 *  revealed. Judging is the one moment with an actual choice, so it keeps its own pair of
 *  buttons; giving up stays reachable underneath them instead of replacing them, for the
 *  clock running out or the host simply choosing not to wait any longer. */
function GameFlowTier({
  room,
  onArmBuzzers,
  onJudge,
  onJudgeSeat,
  onContinue,
  onGiveUp,
}: {
  room: RoomView;
  onArmBuzzers: () => void;
  onJudge: (correct: boolean) => void;
  onJudgeSeat: (seat: number, correct: boolean) => void;
  onContinue: () => void;
  onGiveUp: () => void;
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

  if (open.kind === 'forAll' && open.allAnswer) {
    return (
      <ForAllJudgeTier
        seats={room.seats}
        pending={open.allAnswer.pending}
        onJudgeSeat={onJudgeSeat}
      />
    );
  }

  // An `options` question judges itself the instant the seat holding the floor taps one
  // (`select_answer`) — nothing for the host to accept or reject by hand here, just a
  // "give up" left reachable underneath, the same escape hatch every other stage keeps.
  if (open.options && open.race?.winnerSeat != null) {
    const name = room.seats.find((seat) => seat.seat === open.race?.winnerSeat)?.name ?? '';
    return (
      <Tier>
        <span className="sv-label text-fg-muted">{t('board.options.picking', { name })}</span>
        <Button variant="ghost" size="sm" block onClick={onGiveUp}>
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
    // noRisk never costs anything, whatever the room's own penalty rule says
    // (docs/12-question-engine.md) — the button says so up front rather than surprising
    // whoever presses reject.
    const costsNothing = !room.rules.penalty || open.kind === 'noRisk';
    return (
      <Tier>
        <div className="flex gap-2">
          <Button variant="accept" size="lg" block onClick={() => onJudge(true)}>
            {t('board.judge.accept', { value: `+${price}` })}
          </Button>
          <Button variant="reject" size="lg" block onClick={() => onJudge(false)}>
            {t('board.judge.reject', { value: costsNothing ? '0' : `−${price}` })}
          </Button>
        </div>
        <Button variant="ghost" size="sm" block onClick={onGiveUp}>
          {t('board.next')}
        </Button>
      </Tier>
    );
  }

  if (!open.race) {
    // A secret question is answered by choosing a seat on the main stage itself
    // (SecretHandoff), the same "touching the board, not a button in this panel"
    // principle picking a cell already follows — nothing to arm here.
    if (open.kind === 'secret') return null;
    return (
      <Tier>
        <Button variant="primary" size="xl" block iconEnd="arrow-right" onClick={onArmBuzzers}>
          {t('board.next')}
        </Button>
      </Tier>
    );
  }

  // Armed, waiting for a buzz: nothing to judge yet, but the host can still stop waiting.
  return (
    <Tier>
      <Button variant="ghost" size="sm" block onClick={onGiveUp}>
        {t('board.next')}
      </Button>
    </Tier>
  );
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
  onJudgeSeat,
  onContinue,
  onGiveUp,
}: {
  room: RoomView;
  ready: number;
  onStart: () => void;
  onRemove: () => void;
  onOpenPack: () => void;
  onArmBuzzers: () => void;
  onJudge: (correct: boolean) => void;
  onJudgeSeat: (seat: number, correct: boolean) => void;
  onContinue: () => void;
  onGiveUp: () => void;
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
          onJudgeSeat={onJudgeSeat}
          onContinue={onContinue}
          onGiveUp={onGiveUp}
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
  onJudgeSeat,
  onContinue,
  onGiveUp,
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
  onJudgeSeat: (seat: number, correct: boolean) => void;
  onContinue: () => void;
  onGiveUp: () => void;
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
          onJudgeSeat={onJudgeSeat}
          onContinue={onContinue}
          onGiveUp={onGiveUp}
        />
      ) : null}
      {role === 'player' && !room.game ? (
        <PlayerControls room={room} seat={seat} onReady={onReady} />
      ) : null}
      {children}
    </>
  );
}

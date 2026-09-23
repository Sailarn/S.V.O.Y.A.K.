import type { RoomView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { racesForAnAnswerer } from '@/screens/game/buzzState';
import type { HostActions } from '@/screens/game/HostControls';
import { JudgePad } from '@/screens/game/JudgePad';
import { PanelTier } from '@/screens/game/PanelTier';
import { seatVerdictAmounts, verdictAmounts } from '@/screens/game/verdictAmounts';

/** A `forAll` or `stakeAll` question's own judging: everyone answered at once, so the host
 *  goes through them one by one (`judgeSeatAnswer`, `docs/12-question-engine.md`) — the
 *  first seat still waiting, on the pad, with who is left after it underneath. The question
 *  reveals itself once nobody is left. */
function EveryoneJudgeTier({
  room,
  pending,
  onJudgeSeat,
}: {
  room: RoomView;
  pending: number[];
  onJudgeSeat: HostActions['onJudgeSeat'];
}) {
  const { t } = useTranslation();
  const open = room.game?.open;
  const waiting = room.seats.filter((seat) => pending.includes(seat.seat));
  const [current, ...rest] = waiting;
  if (!open || !current) return null;

  const boardPrice =
    room.game?.rounds[room.game.roundIndex]?.themes[open.themeIndex]?.questions[open.questionIndex]
      ?.price ?? 0;
  const amounts = seatVerdictAmounts(open, {
    seat: current.seat,
    boardPrice,
    penalty: room.rules.penalty,
  });

  return (
    <PanelTier>
      <span className="sv-label">{t('board.forAll.judging')}</span>
      <JudgePad
        key={current.seat}
        who={current.name}
        amounts={amounts}
        onVerdict={(correct, multiplier) => onJudgeSeat(current.seat, correct, multiplier)}
      />
      {rest.length > 0 ? (
        <span className="text-fg-muted text-sm">
          {t('board.forAll.next', { names: rest.map((seat) => seat.name).join(', ') })}
        </span>
      ) : null}
    </PanelTier>
  );
}

/** The host's way out of a question nobody is going to answer — "Далі", quietly, under
 *  whatever else is happening. */
function GiveUpTier({ onGiveUp }: { onGiveUp: () => void }) {
  const { t } = useTranslation();
  return (
    <PanelTier>
      <Button variant="ghost" size="sm" block onClick={onGiveUp}>
        {t('board.next')}
      </Button>
    </PanelTier>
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
export function GameFlowTier({
  room,
  actions,
}: {
  room: RoomView;
  actions: Pick<
    HostActions,
    'onArmBuzzers' | 'onJudge' | 'onJudgeSeat' | 'onContinue' | 'onGiveUp'
  >;
}) {
  const { t } = useTranslation();
  const { onArmBuzzers, onJudge, onJudgeSeat, onContinue, onGiveUp } = actions;
  const open = room.game?.open;
  if (!open) return null;

  if (open.reveal) {
    return (
      <PanelTier>
        <Button variant="primary" size="xl" block iconEnd="arrow-right" onClick={onContinue}>
          {t('board.next')}
        </Button>
      </PanelTier>
    );
  }

  if (open.allAnswer) {
    return (
      <EveryoneJudgeTier room={room} pending={open.allAnswer.pending} onJudgeSeat={onJudgeSeat} />
    );
  }

  const answerer = open.race?.winnerSeat ?? null;
  // A hand-over, a price, an auction or everyone's stakes: the table itself is acting on
  // the main stage, so there is nothing to arm or judge here — only giving up stays
  // reachable, for somebody who never answers.
  const tableIsActing =
    (!racesForAnAnswerer(open.kind) && answerer === null) || open.secretPrice?.chosen === null;
  if (tableIsActing) return <GiveUpTier onGiveUp={onGiveUp} />;

  // An `options` question judges itself the instant the seat holding the floor taps one
  // (`select_answer`) — nothing for the host to accept or reject by hand here, just a
  // "give up" left reachable underneath, the same escape hatch every other stage keeps.
  if (open.options && answerer !== null) {
    const name = room.seats.find((seat) => seat.seat === answerer)?.name ?? '';
    return (
      <PanelTier>
        <span className="sv-label text-fg-muted">{t('board.options.picking', { name })}</span>
        <Button variant="ghost" size="sm" block onClick={onGiveUp}>
          {t('board.next')}
        </Button>
      </PanelTier>
    );
  }

  if (answerer !== null) {
    const boardPrice =
      room.game?.rounds[room.game.roundIndex]?.themes[open.themeIndex]?.questions[
        open.questionIndex
      ]?.price ?? 0;
    const name = room.seats.find((seat) => seat.seat === answerer)?.name ?? '';
    return (
      <PanelTier>
        <JudgePad
          key={`${open.themeIndex}-${open.questionIndex}-${answerer}`}
          who={name}
          amounts={verdictAmounts(open, boardPrice, room.rules.penalty)}
          onVerdict={onJudge}
        />
        <Button variant="ghost" size="sm" block onClick={onGiveUp}>
          {t('board.next')}
        </Button>
      </PanelTier>
    );
  }

  if (!open.race) {
    return (
      <PanelTier>
        <Button variant="primary" size="xl" block iconEnd="arrow-right" onClick={onArmBuzzers}>
          {t('board.next')}
        </Button>
      </PanelTier>
    );
  }

  // Armed, waiting for a buzz: nothing to judge yet, but the host can still stop waiting.
  return <GiveUpTier onGiveUp={onGiveUp} />;
}

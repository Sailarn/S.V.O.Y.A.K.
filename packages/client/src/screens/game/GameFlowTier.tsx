import type { RoomView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { racesForAnAnswerer } from '@/screens/game/buzzState';
import type { HostActions } from '@/screens/game/HostControls';
import { PanelTier } from '@/screens/game/PanelTier';
import { verdictAmounts } from '@/screens/game/verdictAmounts';

/** A `forAll` or `stakeAll` question's own judging: everyone answered at once, so there is
 *  no single floor to hand a verdict to — the host works through whoever is still
 *  `pending`, one seat at a time, and the question reveals itself once the list empties
 *  (`judgeSeatAnswer`, `docs/12-question-engine.md`). For `stakeAll` each row also shows
 *  what that seat staked — hidden from the other players, never from the host. */
function EveryoneJudgeTier({
  seats,
  pending,
  stakes,
  onJudgeSeat,
}: {
  seats: RoomView['seats'];
  pending: number[];
  stakes: Record<number, number> | undefined;
  onJudgeSeat: (seat: number, correct: boolean) => void;
}) {
  const { t } = useTranslation();
  const rows = seats.filter((seat) => pending.includes(seat.seat));

  return (
    <PanelTier>
      <span className="sv-label">{t('board.forAll.judging')}</span>
      <div className="flex flex-col gap-1">
        {rows.map((seat) => (
          <div key={seat.seat} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate font-semibold text-sm">{seat.name}</span>
            {stakes ? (
              <span className="shrink-0 text-fg-muted text-sm tabular-nums">
                {t('board.stakeAll.stakeOf', { amount: stakes[seat.seat] ?? 0 })}
              </span>
            ) : null}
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
      <EveryoneJudgeTier
        seats={room.seats}
        pending={open.allAnswer.pending}
        stakes={open.kind === 'stakeAll' ? open.stakeAll?.stakes : undefined}
        onJudgeSeat={onJudgeSeat}
      />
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
    const { right, wrong } = verdictAmounts(open, boardPrice, room.rules.penalty);
    return (
      <PanelTier>
        <div className="flex gap-2">
          <Button variant="accept" size="lg" block onClick={() => onJudge(true)}>
            {t('board.judge.accept', { value: `+${right}` })}
          </Button>
          <Button variant="reject" size="lg" block onClick={() => onJudge(false)}>
            {t('board.judge.reject', { value: wrong === 0 ? '0' : `−${wrong}` })}
          </Button>
        </div>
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

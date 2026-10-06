import { contentOnScreen, type OpenQuestion, type RoomView, stepsRemain } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { useServerTimeReached } from '@/lib/useServerTimeReached';
import { serverNow } from '@/net/connection';
import { type AutoNext, AutoNextTier } from '@/screens/game/AutoNextTier';
import { racesForAnAnswerer } from '@/screens/game/buzzState';
import type { HostActions } from '@/screens/game/HostControls';
import { JudgePad } from '@/screens/game/JudgePad';
import { PanelTier } from '@/screens/game/PanelTier';
import { waitsForClip } from '@/screens/game/promptStep';
import { seatVerdictAmounts, verdictAmounts } from '@/screens/game/verdictAmounts';
import { writingState } from '@/screens/game/writing';

/** An everyone-answers question (`forAll`, `stakeAll` once staked, the final), from the
 *  host's side (D-72): «Далі» starts everyone writing; while they write, who has sent so
 *  far; once writing is over, the pad goes through the seats one by one — what each wrote,
 *  or that it wrote nothing — and the question reveals itself once nobody is left. */
function EveryoneTier({
  room,
  pending,
  actions,
}: {
  room: RoomView;
  pending: number[];
  actions: Pick<HostActions, 'onArmBuzzers' | 'onJudgeSeat' | 'onGiveUp' | 'onJudgePoints'>;
}) {
  const { t } = useTranslation();
  // A pause means the game stands still: nothing here moves it on until it resumes (D-84).
  const held = room.game?.pausedSince != null;
  const open = room.game?.open;
  // Re-renders the moment the writing clock runs out, to move on to judging.
  useServerTimeReached(open?.answerDeadline ?? null);
  if (!open) return null;

  const state = writingState(open, serverNow());
  if (state === 'notOpen') {
    return (
      <AutoNextTier auto={autoAfterClip(open)} disabled={held} onNext={actions.onArmBuzzers} />
    );
  }
  if (state === 'writing') {
    const sent = pending.filter((seat) => seat in open.answers).length;
    return (
      <PanelTier>
        <span className="text-fg-secondary text-sm">
          {t('board.write.progress', { sent, total: pending.length })}
        </span>
        <Button variant="ghost" size="sm" block disabled={held} onClick={actions.onGiveUp}>
          {t('board.next')}
        </Button>
      </PanelTier>
    );
  }

  // Spots are judged by the pack's own tolerance, all at once (D-106).
  if (open.point) {
    return (
      <PanelTier>
        <Button
          variant="primary"
          size="xl"
          block
          icon="crosshair"
          disabled={held}
          onClick={actions.onJudgePoints}
        >
          {t('board.point.judge')}
        </Button>
      </PanelTier>
    );
  }

  const waiting = room.seats.filter((seat) => pending.includes(seat.seat));
  const [current, ...rest] = waiting;
  if (!current) return null;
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
        said={open.answers[current.seat] ?? null}
        amounts={amounts}
        onVerdict={(outcome, multiplier) => actions.onJudgeSeat(current.seat, outcome, multiplier)}
      />
      {rest.length > 0 ? (
        <span className="text-fg-muted text-sm">
          {t('board.forAll.next', { names: rest.map((seat) => seat.name).join(', ') })}
        </span>
      ) : null}
    </PanelTier>
  );
}

/** What opens the buzzers, or everyone's writing, by itself: the clip on screen ending
 *  (D-68) — said to the host under «Далі», so they do not press it and cut the clip short.
 *  Nothing when there is no clip to wait for. */
function autoAfterClip(open: OpenQuestion): AutoNext {
  return waitsForClip(open.prompt, open.step) ? 'media' : { until: null, heldAt: null };
}

/** The host's way out of a question nobody is going to answer — "Далі", quietly, under
 *  whatever else is happening. */
function GiveUpTier({ onGiveUp, held }: { onGiveUp: () => void; held: boolean }) {
  const { t } = useTranslation();
  return (
    <PanelTier>
      <Button variant="ghost" size="sm" block disabled={held} onClick={onGiveUp}>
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
    | 'onArmBuzzers'
    | 'onJudge'
    | 'onJudgeSeat'
    | 'onJudgePoints'
    | 'onContinue'
    | 'onGiveUp'
    | 'onAdvanceShow'
    | 'onShowQuestion'
    | 'onNextStep'
  >;
}) {
  const { t } = useTranslation();
  // A pause means the game stands still: nothing here moves it on until it resumes (D-84).
  const held = room.game?.pausedSince != null;
  const { onArmBuzzers, onJudge, onContinue, onGiveUp, onAdvanceShow, onShowQuestion, onNextStep } =
    actions;
  const show = room.game?.show;
  // Choosing who picks first happens on the stage.
  if (show) {
    if (show.step === 'chooseFirst') return null;
    // A round's results wait for the host alone (D-92): the table says who is ready.
    if (show.step === 'roundEnd') {
      const ready = room.seats.filter((seat) => seat.ready).length;
      return (
        <PanelTier>
          <Button
            variant="primary"
            size="xl"
            block
            iconEnd="arrow-right"
            disabled={held}
            onClick={onAdvanceShow}
          >
            {t('roundEnd.next')}
          </Button>
          <span className="text-center text-fg-muted text-sm">
            {t('lobby.readyCount', { ready, players: room.seatCount })}
          </span>
        </PanelTier>
      );
    }
    return (
      <AutoNextTier
        auto={{ until: show.until, heldAt: room.game?.pausedSince ?? null }}
        disabled={held}
        onNext={onAdvanceShow}
      />
    );
  }
  const open = room.game?.open;
  if (!open) return null;

  // The picked cell's theme and price are up; «Далі» brings the question itself (D-77).
  if (open.announcing) {
    return (
      <PanelTier>
        <Button
          variant="primary"
          size="xl"
          block
          iconEnd="arrow-right"
          disabled={held}
          onClick={onShowQuestion}
        >
          {t('board.next')}
        </Button>
      </PanelTier>
    );
  }

  // The content still has steps to come (D-80): «Далі» brings the next; nothing is asked
  // of anyone before the last is up, and giving up stays reachable.
  // A step that is not the last has a clock of its own, or waits for its media (D-80).
  if (!open.reveal && contentOnScreen(open) && stepsRemain(open)) {
    const auto =
      open.stepUntil === null
        ? 'media'
        : { until: open.stepUntil, heldAt: room.game?.pausedSince ?? null };
    return (
      <AutoNextTier auto={auto} disabled={held} onNext={onNextStep}>
        <Button variant="ghost" size="sm" block disabled={held} onClick={onGiveUp}>
          {t('board.giveUp')}
        </Button>
      </AutoNextTier>
    );
  }

  if (open.reveal) {
    return (
      <PanelTier>
        <Button
          variant="primary"
          size="xl"
          block
          iconEnd="arrow-right"
          disabled={held}
          onClick={onContinue}
        >
          {t('board.next')}
        </Button>
      </PanelTier>
    );
  }

  if (open.allAnswer) {
    return <EveryoneTier room={room} pending={open.allAnswer.pending} actions={actions} />;
  }

  const answerer = open.race?.winnerSeat ?? null;
  // A hand-over, a price, an auction or everyone's stakes: the table itself is acting on
  // the main stage, so there is nothing to arm or judge here — only giving up stays
  // reachable, for somebody who never answers.
  const tableIsActing =
    (!racesForAnAnswerer(open.kind) && answerer === null) || open.secretPrice?.chosen === null;
  if (tableIsActing) return <GiveUpTier onGiveUp={onGiveUp} held={held} />;

  // An `options` question judges itself the instant the seat holding the floor taps one
  // (`select_answer`) — nothing for the host to accept or reject by hand here, just a
  // "give up" left reachable underneath, the same escape hatch every other stage keeps.
  if (open.options && answerer !== null) {
    const name = room.seats.find((seat) => seat.seat === answerer)?.name ?? '';
    return (
      <PanelTier>
        <span className="sv-label text-fg-muted">{t('board.options.picking', { name })}</span>
        <Button variant="ghost" size="sm" block disabled={held} onClick={onGiveUp}>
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
          {...(open.answers[answerer] ? { said: open.answers[answerer] } : {})}
          amounts={verdictAmounts(open, boardPrice, room.rules.penalty)}
          onVerdict={onJudge}
        />
        <Button variant="ghost" size="sm" block disabled={held} onClick={onGiveUp}>
          {t('board.next')}
        </Button>
      </PanelTier>
    );
  }

  if (!open.race) {
    return <AutoNextTier auto={autoAfterClip(open)} disabled={held} onNext={onArmBuzzers} />;
  }

  // Armed, waiting for a buzz: nothing to judge yet, but the host can still stop waiting.
  return <GiveUpTier onGiveUp={onGiveUp} held={held} />;
}

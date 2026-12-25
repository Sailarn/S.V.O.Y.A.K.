import { contentOnScreen, type RoomView, stepsRemain } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { AutoNextTier } from '@/screens/game/AutoNextTier';
import { racesForAnAnswerer } from '@/screens/game/buzzState';
import { autoAfterClip, EveryoneTier } from '@/screens/game/EveryoneTier';
import { ArmedTier, HeldNext, WaitingTier } from '@/screens/game/HeldNext';
import type { HostActions } from '@/screens/game/HostControls';
import { JudgePad } from '@/screens/game/JudgePad';
import { PanelTier } from '@/screens/game/PanelTier';
import { verdictAmounts } from '@/screens/game/verdictAmounts';

/** Drives the open question through its stages, one host press at a time (D-30): arm the
 *  buzzers, judge whoever the race gave the floor to, then move on. Sits in the exact spot
 *  "Start the game" occupies before play begins — the host's one primary action, whatever
 *  it currently is. Nothing here while the board itself is showing: picking a cell happens
 *  by touching the board, not a button in this panel.
 *
 *  "Далі" is the one way on, a step at a time — the next slide, the buzzers, the answer, back
 *  to the board. Where that step ends the question for somebody still in it, the same button
 *  is held (`HeldNext`, D-241). */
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
    | 'onEndWriting'
    | 'onSkipWaiting'
    | 'onFinishAnswers'
    | 'onJudgePoints'
    | 'onJudgeNumbers'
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
  const {
    onArmBuzzers,
    onJudge,
    onContinue,
    onGiveUp,
    onAdvanceShow,
    onShowQuestion,
    onNextStep,
    onSkipWaiting,
  } = actions;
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
            shortcut="next"
            disabled={held}
            onClick={onAdvanceShow}
          >
            {t('roundEnd.next')}
          </Button>
          <span className="text-center text-fg-muted text-sm">
            {t('lobby.readyCount', { ready, players: room.seats.length })}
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
          shortcut="next"
          disabled={held}
          onClick={onShowQuestion}
        >
          {t('board.next')}
        </Button>
      </PanelTier>
    );
  }

  // The content still has steps to come (D-80): «Далі» brings the next; nothing is asked
  // of anyone before the last is up.
  // A step that is not the last has a clock of its own, or waits for its media (D-80).
  if (!open.reveal && contentOnScreen(open) && stepsRemain(open)) {
    const auto =
      open.stepUntil === null
        ? 'media'
        : { until: open.stepUntil, heldAt: room.game?.pausedSince ?? null };
    return <AutoNextTier auto={auto} disabled={held} onNext={onNextStep} />;
  }

  if (open.reveal) {
    return (
      <PanelTier>
        <Button
          variant="primary"
          size="xl"
          block
          iconEnd="arrow-right"
          shortcut="next"
          disabled={held}
          onClick={onContinue}
        >
          {t('board.next')}
        </Button>
      </PanelTier>
    );
  }

  if (open.allAnswer) {
    return <EveryoneTier room={room} allAnswer={open.allAnswer} actions={actions} />;
  }

  const answerer = open.race?.winnerSeat ?? null;
  // A hand-over, a price, an auction or everyone's stakes: the table itself is acting on
  // the main stage, so there is nothing to arm or judge here - only not waiting any longer.
  const tableIsActing =
    (!racesForAnAnswerer(open.kind) && answerer === null) || open.secretPrice?.chosen === null;
  if (tableIsActing) {
    return <WaitingTier open={open} disabled={held} onSkip={onSkipWaiting} onNext={onGiveUp} />;
  }

  // An `options` question judges itself the instant the seat holding the floor taps one
  // (`select_answer`) - nothing for the host to accept or reject by hand here, only not to
  // wait for them any longer.
  if (open.options && answerer !== null) {
    const name = room.seats.find((seat) => seat.seat === answerer)?.name ?? '';
    return (
      <PanelTier>
        <span className="sv-label text-fg-muted">{t('board.options.picking', { name })}</span>
        <HeldNext disabled={held} onNext={onGiveUp} />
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
          onWrongAndClose={(multiplier) => onJudge('wrong', multiplier, true)}
        />
      </PanelTier>
    );
  }

  if (!open.race) {
    return <AutoNextTier auto={autoAfterClip(open)} disabled={held} onNext={onArmBuzzers} />;
  }

  // Armed, waiting for a buzz: nothing to judge yet, but the host can still stop waiting.
  return <ArmedTier until={open.thinkDeadline} disabled={held} onNext={onGiveUp} />;
}

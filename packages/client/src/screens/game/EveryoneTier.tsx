import type { AllAnswerState, OpenQuestion, RoomView } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { HoldButton } from '@/components/core/HoldButton';
import { useServerTimeReached } from '@/lib/useServerTimeReached';
import { serverNow } from '@/net/connection';
import { type AutoNext, AutoNextTier } from '@/screens/game/AutoNextTier';
import { EveryoneJudging } from '@/screens/game/EveryoneJudging';
import type { HostActions } from '@/screens/game/HostControls';
import { PanelTier } from '@/screens/game/PanelTier';
import { waitsForClip } from '@/screens/game/promptStep';
import { writingState } from '@/screens/game/writing';

/** An everyone-answers question (`forAll`, `stakeAll` once staked, the final), from the
 *  host's side (D-72): «Далі» starts everyone writing; from then on the host marks each
 *  answer as it comes (D-132) — a picture-point question's spots are judged by the pack's
 *  own tolerance instead, and a number question's numbers by its deviation, all at once,
 *  once the writing is over (D-106). */
export function EveryoneTier({
  room,
  allAnswer,
  actions,
}: {
  room: RoomView;
  allAnswer: AllAnswerState;
  actions: Pick<
    HostActions,
    | 'onArmBuzzers'
    | 'onJudgeSeat'
    | 'onEndWriting'
    | 'onFinishAnswers'
    | 'onJudgePoints'
    | 'onJudgeNumbers'
  >;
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
  if (!open.point && !open.number) {
    return (
      <EveryoneJudging
        room={room}
        open={open}
        allAnswer={allAnswer}
        writing={state === 'writing'}
        actions={actions}
      />
    );
  }
  if (state === 'writing') {
    const sent = allAnswer.pending.filter((seat) => seat in open.answers).length;
    return (
      <PanelTier>
        <span className="text-fg-secondary text-sm">
          {t('board.write.progress', { sent, total: allAnswer.pending.length })}
        </span>
        <HoldButton size="sm" block disabled={held} onHeld={actions.onEndWriting}>
          {t('board.everyone.endWriting')}
        </HoldButton>
      </PanelTier>
    );
  }
  return (
    <PanelTier>
      <Button
        variant="primary"
        size="xl"
        block
        icon={open.number ? 'check' : 'crosshair'}
        disabled={held}
        onClick={open.number ? actions.onJudgeNumbers : actions.onJudgePoints}
      >
        {open.number ? t('board.number.judge') : t('board.point.judge')}
      </Button>
    </PanelTier>
  );
}

/** What opens the buzzers, or everyone's writing, by itself: the clip on screen ending
 *  (D-68) — said to the host under «Далі», so they do not press it and cut the clip short.
 *  Nothing when there is no clip to wait for. */
export function autoAfterClip(open: OpenQuestion): AutoNext {
  return waitsForClip(open.prompt, open.step) ? 'media' : { until: null, heldAt: null };
}

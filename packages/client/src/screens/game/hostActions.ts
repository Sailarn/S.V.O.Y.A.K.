import type { HostActions } from '@/screens/game/HostControls';
import type { RoomState } from '@/state/room';

/** The host's controls wired to the room's own commands; opening the pack is the screen's. */
export function hostActionsOf(room: RoomState, onOpenPack: () => void): HostActions {
  return {
    onStart: room.start,
    onRemove: room.removeRoom,
    onRestart: room.restart,
    onShowShare: room.showShare,
    onJudgePoints: room.judgePoints,
    onJudgeNumbers: room.judgeNumbers,
    onOpenPack,
    onArmBuzzers: room.armBuzzers,
    onJudge: room.judge,
    onJudgeSeat: room.judgeSeat,
    onEndWriting: room.endWriting,
    onSkipWaiting: () => room.skipWaiting(),
    onFinishAnswers: room.finishAnswers,
    onContinue: room.continueGame,
    onGiveUp: room.giveUp,
    onAdvanceShow: room.advanceShow,
    onShowQuestion: room.showQuestion,
    onSetPicker: room.setPicker,
    onNextStep: room.nextStep,
    onOpenLookBack: room.openLookBack,
    onWatchersOnlySound: (on) => room.setLiveRules({ watchersOnlySound: on }),
    onPause: room.setPaused,
    onJumpToRound: room.jumpToRound,
    onMoveSeat: room.moveSeat,
    onAddSeat: room.addSeat,
    onRemoveSeat: room.removeSeat,
    onLiveRules: room.setLiveRules,
    onSetAccess: room.setAccess,
    onSetAppealRight: room.setAppealRight,
  };
}

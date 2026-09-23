import type { LiveRules, RoomView } from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { GameFlowTier } from '@/screens/game/GameFlowTier';
import { PanelTier } from '@/screens/game/PanelTier';
import { HostToolsSheet } from '@/screens/game/tools/HostToolsSheet';

/** Everything the host's side panel can ask the room to do. */
export interface HostActions {
  onStart: () => void;
  onRemove: () => void;
  onOpenPack: () => void;
  onArmBuzzers: () => void;
  onJudge: (correct: boolean, multiplier: number) => void;
  onJudgeSeat: (seat: number, correct: boolean, multiplier: number) => void;
  onContinue: () => void;
  onGiveUp: () => void;
  /** Moves the show on to its next card (D-74). */
  onAdvanceShow: () => void;
  /** Switches sound between every device and watchers' screens only (D-57). */
  onWatchersOnlySound: (on: boolean) => void;
  /** Pauses the game for the players, or lets it run again. */
  onPause: (paused: boolean) => void;
  /** Moves the board to another round, back or forth. */
  onJumpToRound: (roundIndex: number) => void;
  /** Moves whoever sits in one seat to another; whoever sat there moves back. */
  onMoveSeat: (from: number, to: number) => void;
  /** Changes the rules that may change mid-game (D-57, D-69). */
  onLiveRules: (rules: Partial<LiveRules>) => void;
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
    <PanelTier>
      <Button variant="accept" size="xl" block icon="play" onClick={onStart}>
        {t('lobby.start')}
      </Button>
      <span className="text-center text-sm text-fg-muted">
        {t('lobby.readyCount', { ready, players: room.seatCount })}
      </span>
    </PanelTier>
  );
}

/** What the host can do: start the game (or, once it has, drive the open question forward),
 *  and everything else from the tools menu. */
export function HostControls({
  room,
  ready,
  actions,
}: {
  room: RoomView;
  ready: number;
  actions: HostActions;
}) {
  const { t } = useTranslation();
  const [toolsOpen, setToolsOpen] = useState(false);

  return (
    <>
      {room.game ? (
        <GameFlowTier room={room} actions={actions} />
      ) : (
        <StartTier room={room} ready={ready} onStart={actions.onStart} />
      )}

      <PanelTier>
        <Button variant="secondary" block icon="hammer" onClick={() => setToolsOpen(true)}>
          {t('tools.open')}
        </Button>
      </PanelTier>
      {toolsOpen ? (
        <HostToolsSheet room={room} actions={actions} onClose={() => setToolsOpen(false)} />
      ) : null}
    </>
  );
}

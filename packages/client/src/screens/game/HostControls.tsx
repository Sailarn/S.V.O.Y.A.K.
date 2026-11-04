import {
  type LiveRules,
  moduleUnderway,
  type OpenQuestion,
  type RoomView,
  type SetAccess,
  type VerdictOutcome,
} from '@svoyak/protocol';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { connection } from '@/net/connection';
import { GameFlowTier } from '@/screens/game/GameFlowTier';
import { LookBackTier } from '@/screens/game/LookBackTier';
import { PanelTier } from '@/screens/game/PanelTier';
import { HostToolsSheet } from '@/screens/game/tools/HostToolsSheet';
import { HostModulePanel } from '@/screens/modules/HostModulePanel';
import { moduleScreen } from '@/screens/modules/moduleStageParts';

/** Everything the host's side panel can ask the room to do. */
export interface HostActions {
  onStart: () => void;
  onRemove: () => void;
  /** Starts the game over, back in the lobby (D-91). */
  onRestart: () => void;
  /** Judges every spot of an everyone-answers picture-point question at once (D-106). */
  onJudgePoints: () => void;
  onOpenPack: () => void;
  onArmBuzzers: () => void;
  onJudge: (outcome: VerdictOutcome, multiplier: number, close?: boolean) => void;
  onJudgeSeat: (seat: number, outcome: VerdictOutcome, multiplier: number) => void;
  /** Ends everyone's writing before its clock (D-132). */
  onEndWriting: () => void;
  /** Sums up an everyone-answers question (D-132). */
  onFinishAnswers: () => void;
  onContinue: () => void;
  onGiveUp: () => void;
  /** Moves the show on to its next card (D-74). */
  onAdvanceShow: () => void;
  /** Moves on from a picked cell's theme and price to its question (D-77). */
  onShowQuestion: () => void;
  /** Gives the turn to pick to another seated player. */
  onSetPicker: (seat: number) => void;
  /** Moves the question's content on to its next step (D-80). */
  onNextStep: () => void;
  onOpenLookBack: () => void;
  /** Switches sound between every device and watchers' screens only (D-57). */
  onWatchersOnlySound: (on: boolean) => void;
  /** Pauses the game for the players, or lets it run again. */
  onPause: (paused: boolean) => void;
  /** Moves the board to another round, back or forth. */
  onJumpToRound: (roundIndex: number) => void;
  /** Moves whoever sits in one seat to another; whoever sat there moves back. */
  onMoveSeat: (from: number, to: number) => void;
  /** Adds an empty seat at the end of the table. */
  onAddSeat: () => void;
  /** Takes a seat away with its score; whoever sat in it is sent out. */
  onRemoveSeat: (seat: number) => void;
  /** Changes the rules that may change mid-game (D-57, D-69). */
  onLiveRules: (rules: Partial<LiveRules>) => void;
  /** Changes the way into the room mid-game: password, listing, voice link (D-152). */
  onSetAccess: (access: Omit<SetAccess, 't'>) => void;
  /** Lets a seat appeal, or takes the right away (D-151). */
  onSetAppealRight: (seat: number, allowed: boolean) => void;
  /** Puts the game's QR code, PIN and link on every screen, or takes it down (D-99). */
  onShowShare: (shown: boolean) => void;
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

/** The answer, for the host to go by — and argue over (D-97): its words only, and the
 *  pack's answers not to accept, from the moment a cell is picked until the table sees it
 *  revealed. Just above the chat. */
function HostAnswer({ open }: { open: OpenQuestion | null }) {
  const { t } = useTranslation();
  const right = open?.hostAnswer?.right ?? [];
  const wrong = open?.hostAnswer?.wrong ?? [];
  if (!open || open.reveal || right.length + wrong.length === 0) return null;
  return (
    <PanelTier>
      <span className="sv-label">{t('board.hostAnswer')}</span>
      {right.map((line) => (
        <p key={line} className="whitespace-pre-line font-semibold text-gold-400 text-sm">
          {line}
        </p>
      ))}
      {wrong.length > 0 ? (
        <>
          <span className="sv-label">{t('board.hostWrong')}</span>
          {wrong.map((line) => (
            <p key={line} className="whitespace-pre-line text-red-300 text-sm">
              {line}
            </p>
          ))}
        </>
      ) : null}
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
  const paused = room.game?.pausedSince != null;

  return (
    <>
      {room.game?.open?.pointBroken ? (
        <PanelTier>
          <p className="text-amber-300 text-sm">{t('board.point.broken')}</p>
        </PanelTier>
      ) : null}
      {room.game?.open?.unknownType ? (
        <PanelTier>
          <p className="text-amber-300 text-sm">
            {t('board.unknownType', { type: room.game.open.unknownType })}
          </p>
        </PanelTier>
      ) : null}
      {room.game?.open?.hostNote ? (
        <PanelTier>
          <span className="sv-label">{t('board.hostNote')}</span>
          <p className="whitespace-pre-line text-fg-secondary text-sm">{room.game.open.hostNote}</p>
        </PanelTier>
      ) : null}
      {room.game?.open && moduleUnderway(room.game.open) && room.game.open.module ? (
        <HostModulePanel
          screen={moduleScreen(room.game.open.module)}
          players={room.seats.map(({ seat, name, pic }) => ({ seat, name, pic }))}
          settled={null}
          onUse={(choice) => connection.send({ t: 'module_use', ...choice })}
          onEnd={() => connection.send({ t: 'module_end' })}
          onSettle={(accept) => connection.send({ t: 'module_settle', accept })}
        />
      ) : room.game ? (
        <>
          <GameFlowTier room={room} actions={actions} />
          <LookBackTier room={room} onOpen={actions.onOpenLookBack} />
        </>
      ) : (
        <StartTier room={room} ready={ready} onStart={actions.onStart} />
      )}

      <PanelTier>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon="hammer"
            className="flex-1"
            onClick={() => setToolsOpen(true)}
          >
            {t('tools.short')}
          </Button>
          {/* The pause is the one tool the host reaches for in a hurry, at any moment of
              the game: it sits beside the menu, not in it. */}
          {room.game && room.phase !== 'ended' ? (
            <Button
              variant={paused ? 'primary' : 'secondary'}
              size="sm"
              icon={paused ? 'play' : 'pause'}
              shortcut="pause"
              className="flex-1"
              onClick={() => actions.onPause(!paused)}
            >
              {paused ? t('hostPause.resume') : t('hostPause.pause')}
            </Button>
          ) : null}
        </div>
      </PanelTier>
      <HostAnswer open={room.game?.open ?? null} />
      {toolsOpen ? (
        <HostToolsSheet room={room} actions={actions} onClose={() => setToolsOpen(false)} />
      ) : null}
    </>
  );
}

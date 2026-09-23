import type { RoomView } from '@svoyak/protocol';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { VolumeControl } from '@/components/core/VolumeControl';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { usePreloadRound } from '@/lib/preloadRound';
import { useIndexable } from '@/lib/useIndexable';
import { useLayout } from '@/lib/useLayout';
import { useTimerRing } from '@/lib/useTimerRing';
import { activeTimer } from '@/screens/game/activeTimer';
import { ChatPanel } from '@/screens/game/ChatPanel';
import { GameStage } from '@/screens/game/GameStage';
import { PlayersStrip } from '@/screens/game/PlayersStrip';
import { RolePanel } from '@/screens/game/RolePanel';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { useRoom } from '@/state/room';
import { useRoomVolume } from '@/state/sound';

/** Under this many seconds left, the stage's own border ring turns the same red the
 *  buzzer's penalty state uses — the same "running out" cue everywhere it appears. */
const URGENT_SECONDS = 5;

/** The whole game, from the moment you walk in. Waiting is not a separate screen: the
 *  frame — bar, stage, seats, panel — is already the game's, and only the stage changes
 *  when the host starts. Arriving somewhere and then arriving again is one arrival too
 *  many. */
export function GameScreen({
  room,
  onLeave,
  onOpenPack,
}: {
  room: RoomView;
  onLeave: () => void;
  onOpenPack: (packId: string) => void;
}) {
  const { t } = useTranslation();
  const layout = useLayout();
  const role = useRoom((state) => state.role);
  const mySeat = useRoom((state) => state.seat);
  const start = useRoom((state) => state.start);
  const removeRoom = useRoom((state) => state.removeRoom);
  const kick = useRoom((state) => state.kick);
  const setReady = useRoom((state) => state.setReady);
  const say = useRoom((state) => state.say);
  const armBuzzers = useRoom((state) => state.armBuzzers);
  const judge = useRoom((state) => state.judge);
  const judgeSeat = useRoom((state) => state.judgeSeat);
  const continueGame = useRoom((state) => state.continueGame);
  const giveUp = useRoom((state) => state.giveUp);
  const setLiveRules = useRoom((state) => state.setLiveRules);
  const volume = useRoomVolume();
  // The panel and the chat are optional, not hidden: collapsed, each leaves its own
  // labelled way back in the same place. Open on a desk, out of the way on a phone.
  const [panelOpen, setPanelOpen] = useState(true);
  const [chatOpen, setChatOpen] = useState(layout === 'd');
  useIndexable(false);

  const isHost = role === 'host';
  const ready = room.seats.filter((seat) => seat.ready).length;
  // Waiting, playing and ended each get their own bar state — a round number means
  // nothing once there is no more board left to play.
  const stateLabel =
    room.phase === 'ended'
      ? t('end.badge')
      : room.game
        ? t('lobby.round', { current: room.game.roundIndex + 1, total: room.game.rounds.length })
        : t('lobby.waiting');
  const stateTone = room.phase === 'ended' ? 'accept' : room.game ? 'neutral' : 'warn';
  const open = room.game?.open;
  // The stage's own border doubles as the answer clock — a conic-gradient ring drawn
  // around the card everything else (question, handoff, auction) sits inside, rather than
  // a number ticking down inside it. Its own small overlay element (D-56), not the whole
  // card, so the question content sitting alongside it is never touched by it.
  const { deadline: timerDeadline, totalMs: timerTotalMs } = activeTimer(open, room.rules);
  const timerRef = useRef<HTMLDivElement>(null);
  usePreloadRound(room.game ? room.packId : null, room.game?.roundIndex ?? null);
  useTimerRing(timerRef, timerDeadline, timerTotalMs, URGENT_SECONDS * 1000);

  useEffect(() => {
    document.title = `${room.name} · S.V.O.Y.A.K`;
    return () => {
      document.title = 'S.V.O.Y.A.K';
    };
  }, [room.name]);

  return (
    <Screen>
      <ScreenBar>
        <Wordmark>S.V.O.Y.A.K</Wordmark>
        {/* Which round this is matters just as much on a phone as on the desk — it stays
            a real label on both, not a dot with the number hidden in a tooltip. */}
        <Badge tone={stateTone} {...(room.game ? {} : { dot: true })}>
          {stateLabel}
        </Badge>
        <BarSpacer />
        <VolumeControl level={volume.level} onChange={volume.setLevel} />
        <ScreenTools />
        <IconButton
          icon="log-out"
          label={t('lobby.leave')}
          variant="quiet"
          size="sm"
          className="phone:size-10"
          onClick={onLeave}
        />
      </ScreenBar>

      <div className="flex min-h-0 flex-1 gap-2 overflow-hidden p-2 desk:flex-row phone:flex-col">
        {/* Its own box: on a phone the stage gives way before the seats do, and nothing
            in this column may paint over the panel underneath it. */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden">
          <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-md border border-line-subtle bg-(image:--surface-table) p-3 phone:basis-45">
            {timerDeadline !== null ? (
              <div
                ref={timerRef}
                aria-hidden="true"
                className="sv-timer-ring pointer-events-none absolute inset-0 rounded-md"
              />
            ) : null}
            <GameStage room={room} />
          </div>

          <PlayersStrip
            seats={room.seats}
            seatCount={room.seatCount}
            mySeat={mySeat}
            pickerSeat={room.game?.pickerSeat ?? null}
            {...(isHost ? { onKick: kick } : {})}
          />
        </div>

        {/* Everyone gets the panel, watchers included: chat is not a privilege. */}
        <aside
          className={
            panelOpen
              ? 'flex min-h-0 shrink-0 flex-col gap-2 desk:w-85 phone:max-h-[55%]'
              : 'flex shrink-0 gap-2'
          }
        >
          {panelOpen ? (
            <>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="sv-label flex min-h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-line-subtle text-fg-muted hover:border-line-strong hover:bg-white/6 hover:text-fg phone:min-h-11"
              >
                <Icon name={layout === 'd' ? 'chevron-right' : 'chevron-down'} size={14} />
                {t('lobby.collapsePanel')}
              </button>

              <RolePanel
                room={room}
                role={role ?? 'watcher'}
                seat={mySeat}
                ready={ready}
                onReady={setReady}
                hostActions={{
                  onStart: start,
                  onRemove: removeRoom,
                  onOpenPack: () => onOpenPack(room.packId),
                  onArmBuzzers: armBuzzers,
                  onJudge: judge,
                  onJudgeSeat: judgeSeat,
                  onContinue: continueGame,
                  onGiveUp: giveUp,
                  onWatchersOnlySound: (on) => setLiveRules({ watchersOnlySound: on }),
                }}
              >
                <ChatPanel
                  feed={room.feed}
                  open={chatOpen}
                  onToggle={() => setChatOpen((open) => !open)}
                  onSay={say}
                />
              </RolePanel>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setPanelOpen(true)}
              className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-line bg-surface-1 px-2 text-fg-secondary hover:border-line-strong hover:bg-surface-2 hover:text-fg desk:w-11 desk:flex-col"
            >
              <Icon name={layout === 'd' ? 'chevron-left' : 'chevron-up'} size={16} />
              <span className={layout === 'd' ? 'sv-label [writing-mode:vertical-rl]' : 'sv-label'}>
                {t('lobby.panel')}
              </span>
            </button>
          )}
        </aside>
      </div>
    </Screen>
  );
}

import type { RoomView } from '@svoyak/protocol';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { Logo } from '@/components/Logo';
import { BarSpacer, Screen, ScreenBar } from '@/components/Screen';
import { usePreloadRound } from '@/lib/preloadRound';
import { unlockSounds } from '@/lib/sound/soundBoard';
import { useGameSounds } from '@/lib/sound/useGameSounds';
import { useIndexable } from '@/lib/useIndexable';
import { useLayout } from '@/lib/useLayout';
import { useTimerRing } from '@/lib/useTimerRing';
import { AppealBanner, AppealVote } from '@/screens/game/Appeal';
import { activeTimer, pickTimer } from '@/screens/game/activeTimer';
import { barState } from '@/screens/game/barState';
import { ChatPanel } from '@/screens/game/ChatPanel';
import { useChatUnread } from '@/screens/game/chatUnread';
import { GameStage } from '@/screens/game/GameStage';
import { PauseBanner } from '@/screens/game/PauseBanner';
import { PickRing } from '@/screens/game/PickRing';
import { ProfileButton } from '@/screens/game/ProfilePanel';
import { RolePanel } from '@/screens/game/RolePanel';
import { ShareOverlay } from '@/screens/game/ShareOverlay';
import { TableSeats } from '@/screens/game/TableSeats';
import { UnreadBadge } from '@/screens/game/UnreadBadge';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { useRoom } from '@/state/room';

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
  const voteAppeal = useRoom((state) => state.voteAppeal);
  const settleAppeal = useRoom((state) => state.settleAppeal);
  const start = useRoom((state) => state.start);
  const removeRoom = useRoom((state) => state.removeRoom);
  const setReady = useRoom((state) => state.setReady);
  const say = useRoom((state) => state.say);
  const reportPreload = useRoom((state) => state.reportPreload);
  const armBuzzers = useRoom((state) => state.armBuzzers);
  const judge = useRoom((state) => state.judge);
  const judgeSeat = useRoom((state) => state.judgeSeat);
  const endWriting = useRoom((state) => state.endWriting);
  const finishAnswers = useRoom((state) => state.finishAnswers);
  const continueGame = useRoom((state) => state.continueGame);
  const giveUp = useRoom((state) => state.giveUp);
  const advanceShow = useRoom((state) => state.advanceShow);
  const showQuestion = useRoom((state) => state.showQuestion);
  const setPicker = useRoom((state) => state.setPicker);
  const nextStep = useRoom((state) => state.nextStep);
  const changeVerdict = useRoom((state) => state.changeVerdict);
  const awardQuestion = useRoom((state) => state.awardQuestion);
  const setLiveRules = useRoom((state) => state.setLiveRules);
  const setAccess = useRoom((state) => state.setAccess);
  const setAppealRight = useRoom((state) => state.setAppealRight);
  const setPaused = useRoom((state) => state.setPaused);
  const jumpToRound = useRoom((state) => state.jumpToRound);
  const restart = useRoom((state) => state.restart);
  const showShare = useRoom((state) => state.showShare);
  const judgePoints = useRoom((state) => state.judgePoints);
  const moveSeat = useRoom((state) => state.moveSeat);
  const addSeat = useRoom((state) => state.addSeat);
  const removeSeat = useRoom((state) => state.removeSeat);
  // The panel and the chat are optional, not hidden: collapsed, each leaves its own
  // labelled way back in the same place. Open on a desk, out of the way on a phone.
  const phone = layout === 'p';
  // On a phone the stage comes first: once the game is on, a player's or watcher's panel —
  // seats, controls, chat — starts folded under it. The host's stays open: the judge pad
  // and «Далі» live there. Before the start it is open for the ready button, and folds by
  // itself when the game starts, unless its owner has already opened or closed it.
  const started = room.game !== null;
  const [panelOpen, setPanelOpen] = useState(() => !phone || role === 'host' || !started);
  const panelTouched = useRef(false);
  const togglePanel = (open: boolean) => {
    panelTouched.current = true;
    setPanelOpen(open);
  };
  useEffect(() => {
    if (started && phone && role !== 'host' && !panelTouched.current) setPanelOpen(false);
  }, [started, phone, role]);
  // Folded to start with, on every screen: the table is what matters; the unread count
  // says when there is something to read.
  const [chatOpen, setChatOpen] = useState(false);
  // Kept here, not in the chat: it has to keep counting while the chat — or the whole
  // panel — is folded, and show on whichever launcher is on screen.
  const unread = useChatUnread(room.feed, panelOpen && chatOpen);
  useIndexable(false);

  const ready = room.seats.filter((seat) => seat.ready).length;
  const bar = barState(room);
  // The stage's own border doubles as the answer clock — a conic-gradient ring drawn
  // around the card everything else (question, handoff, auction) sits inside, rather than
  // a number ticking down inside it. Its own small overlay element (D-56), not the whole
  // card, so the question content sitting alongside it is never touched by it.
  const { soundOff } = useGameSounds(room);
  const clock = activeTimer(room.game, room.rules);
  const pickClock = pickTimer(room.game);
  const timerRef = useRef<HTMLDivElement>(null);
  usePreloadRound(room, reportPreload);
  useTimerRing(timerRef, clock, URGENT_SECONDS * 1000);

  useEffect(() => {
    document.title = `${room.name} · S.V.O.Y.A.K`;
    return () => {
      document.title = 'S.V.O.Y.A.K';
    };
  }, [room.name]);

  return (
    <Screen>
      <ScreenBar tight>
        <Logo size="bar" />
        {/* Which round this is matters just as much on a phone as on the desk — it stays
            a real label on both, not a dot with the number hidden in a tooltip. */}
        <Badge tone={bar.tone} {...(room.game ? {} : { dot: true })}>
          {t(bar.key, bar.params)}
        </Badge>
        {soundOff && !phone ? (
          // Its own tap is what turns the sound on (D-136).
          <Button variant="danger" size="sm" icon="volume-x" onClick={unlockSounds}>
            {t('board.soundOff')}
          </Button>
        ) : null}
        <BarSpacer />
        {soundOff && phone ? (
          // A phone's bar has no room for the words: the same tap, as an icon by settings.
          <IconButton
            icon="volume-x"
            label={t('board.soundOff')}
            variant="danger"
            size="sm"
            className="phone:size-10"
            onClick={unlockSounds}
          />
        ) : null}
        <ScreenTools />
        <ProfileButton />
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
            {clock.deadline !== null ? (
              <div
                ref={timerRef}
                aria-hidden="true"
                className="sv-timer-ring pointer-events-none absolute inset-0 rounded-md"
              />
            ) : null}
            <GameStage room={room} />
            {room.shareShown ? (
              <ShareOverlay
                roomId={room.roomId}
                pin={room.pin}
                {...(role === 'host' ? { onClose: () => showShare(false) } : {})}
              />
            ) : null}
            {room.game?.pausedSince != null && room.phase !== 'ended' ? (
              <PauseBanner pausedFor={room.game.pausedFor} isHost={role === 'host'} />
            ) : null}
            <AppealBanner room={room} />
            <AppealVote
              room={room}
              isHost={role === 'host'}
              seat={mySeat}
              onVote={voteAppeal}
              onSettle={settleAppeal}
            />
          </div>

          {phone ? null : <TableSeats room={room} />}
        </div>

        {/* Everyone gets the panel, watchers included: chat is not a privilege. */}
        <aside
          className={
            panelOpen
              ? 'flex min-h-0 shrink-0 flex-col gap-2 desk:w-85 phone:max-h-[60%] phone:overflow-y-auto'
              : 'flex shrink-0 gap-2'
          }
        >
          {panelOpen ? (
            <>
              <button
                type="button"
                onClick={() => togglePanel(false)}
                className="sv-label flex min-h-7 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-line-subtle text-fg-muted hover:border-line-strong hover:bg-white/6 hover:text-fg phone:min-h-11"
              >
                <Icon name={layout === 'd' ? 'chevron-right' : 'chevron-down'} size={14} />
                {t('lobby.collapsePanel')}
              </button>

              {/* On a phone the seats fold away with the panel: the stage is what a player
                  needs in hand — the board, the media, the buzzer. */}
              {phone ? <TableSeats room={room} /> : null}
              <RolePanel
                room={room}
                role={role ?? 'watcher'}
                seat={mySeat}
                ready={ready}
                onReady={setReady}
                hostActions={{
                  onStart: start,
                  onRemove: removeRoom,
                  onRestart: restart,
                  onShowShare: showShare,
                  onJudgePoints: judgePoints,
                  onOpenPack: () => onOpenPack(room.packId),
                  onArmBuzzers: armBuzzers,
                  onJudge: judge,
                  onJudgeSeat: judgeSeat,
                  onEndWriting: endWriting,
                  onFinishAnswers: finishAnswers,
                  onContinue: continueGame,
                  onGiveUp: giveUp,
                  onAdvanceShow: advanceShow,
                  onShowQuestion: showQuestion,
                  onSetPicker: setPicker,
                  onNextStep: nextStep,
                  onWatchersOnlySound: (on) => setLiveRules({ watchersOnlySound: on }),
                  onPause: setPaused,
                  onJumpToRound: jumpToRound,
                  onMoveSeat: moveSeat,
                  onAddSeat: addSeat,
                  onRemoveSeat: removeSeat,
                  onLiveRules: setLiveRules,
                  onSetAccess: setAccess,
                  onSetAppealRight: setAppealRight,
                }}
              >
                <ChatPanel
                  feed={room.feed}
                  {...(role === 'host'
                    ? {
                        changing: {
                          penalty: room.rules.penalty,
                          seats: room.seats.map(({ seat, name }) => ({ seat, name })),
                          onChange: changeVerdict,
                          onAward: awardQuestion,
                        },
                      }
                    : {})}
                  open={chatOpen}
                  onToggle={() => setChatOpen((open) => !open)}
                  onSay={say}
                  unread={unread}
                  fullScreen={phone}
                />
              </RolePanel>
            </>
          ) : (
            <button
              type="button"
              onClick={() => togglePanel(true)}
              className="relative flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-line bg-surface-1 px-2 text-fg-secondary hover:border-line-strong hover:bg-surface-2 hover:text-fg desk:w-11 desk:flex-col"
            >
              <Icon name={layout === 'd' ? 'chevron-left' : 'chevron-up'} size={16} />
              <span className={layout === 'd' ? 'sv-label [writing-mode:vertical-rl]' : 'sv-label'}>
                {t('lobby.panel')}
              </span>
              <UnreadBadge count={unread} />
              {/* On a phone the seats fold away with the panel, the picker's ring with them:
                  it runs round this button instead, the same as the chat's count does. */}
              {phone && pickClock.deadline !== null ? <PickRing clock={pickClock} /> : null}
            </button>
          )}
        </aside>
      </div>
    </Screen>
  );
}

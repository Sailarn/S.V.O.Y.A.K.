import type { RoomView } from '@svoyak/protocol';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { Screen } from '@/components/Screen';
import { usePreloadRound } from '@/lib/preloadRound';
import { useGameSounds } from '@/lib/sound/useGameSounds';
import { useIndexable } from '@/lib/useIndexable';
import { useLayout } from '@/lib/useLayout';
import { useTimerRing } from '@/lib/useTimerRing';
import { AppealBanner, AppealVote } from '@/screens/game/Appeal';
import { activeTimer, pickTimer } from '@/screens/game/activeTimer';
import { ChatPanel } from '@/screens/game/ChatPanel';
import { isTalkTab, useChatTab } from '@/screens/game/chatTab';
import { useChatUnread } from '@/screens/game/chatUnread';
import { FinishedWindow } from '@/screens/game/FinishedWindow';
import { finishedHeadings } from '@/screens/game/finishedLines';
import { GameBar } from '@/screens/game/GameBar';
import { GameStage } from '@/screens/game/GameStage';
import { hostActionsOf } from '@/screens/game/hostActions';
import { PauseBanner } from '@/screens/game/PauseBanner';
import { PickRing } from '@/screens/game/PickRing';
import { RolePanel } from '@/screens/game/RolePanel';
import { ShareOverlay } from '@/screens/game/ShareOverlay';
import { TableSeats } from '@/screens/game/TableSeats';
import { TurnLine } from '@/screens/game/TurnLine';
import { UnreadBadge } from '@/screens/game/UnreadBadge';
import { useLookEnds } from '@/screens/game/useLookEnds';
import { usePanelFold } from '@/screens/game/usePanelFold';
import { useFinishedQuestion } from '@/state/finishedQuestion';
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
  const setReady = useRoom((state) => state.setReady);
  const say = useRoom((state) => state.say);
  const reportPreload = useRoom((state) => state.reportPreload);
  const changeScore = useRoom((state) => state.changeScore);
  const awardQuestion = useRoom((state) => state.awardQuestion);
  const openFinished = useFinishedQuestion((state) => state.open);
  const showShare = useRoom((state) => state.showShare);
  // The panel and the chat are optional, not hidden: collapsed, each leaves its own
  // labelled way back in the same place. Open on a desk, out of the way on a phone.
  const phone = layout === 'phone';
  const { panelOpen, togglePanel } = usePanelFold({ phone, role, started: room.game !== null });
  // Folded to start with, on every screen: the table is what matters; the unread count
  // says when there is something to read.
  const [chatOpen, setChatOpen] = useState(false);
  // Kept here, not in the chat: it has to keep counting while the chat — or the whole
  // panel — is folded, and show on whichever launcher is on screen.
  const [chatTab, setChatTab] = useChatTab();
  const unread = useChatUnread(room.feed, panelOpen && chatOpen && isTalkTab(chatTab));
  // On a phone the chat it was opened from fills the screen too.
  useLookEnds(room.game, () => {
    if (phone) setChatOpen(false);
  });
  useIndexable(false);

  const ready = room.seats.filter((seat) => seat.ready).length;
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
    <Screen className="sv-no-select">
      <FinishedWindow packId={room.packId} feed={room.feed} />
      <GameBar room={room} soundOff={soundOff} phone={phone} onLeave={onLeave} />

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
            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
              <TurnLine room={room} isHost={role === 'host'} mySeat={mySeat} />
              <div className="flex min-h-0 min-w-0 flex-1">
                <GameStage room={room} />
              </div>
            </div>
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
                <Icon name={layout === 'desktop' ? 'chevron-right' : 'chevron-down'} size={14} />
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
                hostActions={hostActionsOf(useRoom.getState(), () => onOpenPack(room.packId))}
              >
                <ChatPanel
                  feed={room.feed}
                  finished={{
                    headings: finishedHeadings(room.feed, room.game?.rounds ?? []),
                    onOpen: openFinished,
                  }}
                  {...(role === 'host' && room.phase === 'playing'
                    ? {
                        changing: {
                          penalty: room.rules.penalty,
                          seats: room.seats.map(({ seat, name }) => ({ seat, name })),
                          onChange: changeScore,
                          onAward: awardQuestion,
                        },
                      }
                    : {})}
                  open={chatOpen}
                  tab={chatTab}
                  onTab={setChatTab}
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
              <Icon name={layout === 'desktop' ? 'chevron-left' : 'chevron-up'} size={16} />
              <span
                className={
                  layout === 'desktop' ? 'sv-label [writing-mode:vertical-rl]' : 'sv-label'
                }
              >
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

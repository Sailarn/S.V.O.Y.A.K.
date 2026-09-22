import type { GameRules, OpenQuestion, RoomView } from '@svoyak/protocol';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/core/Badge';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { useIndexable } from '@/lib/useIndexable';
import { useLayout } from '@/lib/useLayout';
import { useTimerRing } from '@/lib/useTimerRing';
import { BoardStage } from '@/screens/game/BoardStage';
import { ChatPanel } from '@/screens/game/ChatPanel';
import { EndScreen } from '@/screens/game/EndScreen';
import { LobbyStage } from '@/screens/game/LobbyStage';
import { PlayersStrip } from '@/screens/game/PlayersStrip';
import { QuestionStage } from '@/screens/game/QuestionStage';
import { RolePanel } from '@/screens/game/RolePanel';
import { SecretHandoff } from '@/screens/game/SecretHandoff';
import { StakeAuction } from '@/screens/game/StakeAuction';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { useRoom } from '@/state/room';

/** Under this many seconds left, the stage's own border ring turns the same red the
 *  buzzer's penalty state uses — the same "running out" cue everywhere it appears. */
const URGENT_SECONDS = 5;

/** Which of the table's two clocks (D-54) the stage's own ring should show right now, and
 *  that clock's own full window. Whoever currently holds the floor has their own personal
 *  `answerDeadline` — a fresh `answerSeconds` every time, so its window is always that same
 *  fixed length. Nobody holding it yet means the table's shared `thinkDeadline` is the one
 *  running instead — its own window is measured from when the buzzers were last (re-)armed
 *  (`race.openedAt`) to the deadline itself, since a re-arm after a pause can have pushed
 *  that deadline out past the room's own `thinkSeconds`. Neither clock shows once the
 *  question is decided, or before it has ever been armed at all.
 *
 *  `phase` names which clock this is, for no reason the ring's own math needs — only so
 *  the caller can key its element by it (D-56): switching from one clock to the other
 *  hands the ring a new deadline while its CSS animation is already running, which does
 *  not restart it on its own, so the sweep has to be forced to remount instead of merely
 *  re-rendered. */
function activeTimer(
  open: OpenQuestion | null | undefined,
  rules: GameRules,
): { deadline: number | null; totalMs: number; phase: 'think' | 'answer' | null } {
  if (!open || open.reveal) return { deadline: null, totalMs: 0, phase: null };
  if (open.race?.winnerSeat != null) {
    return { deadline: open.answerDeadline, totalMs: rules.answerSeconds * 1000, phase: 'answer' };
  }
  if (open.race && open.thinkDeadline !== null) {
    return {
      deadline: open.thinkDeadline,
      totalMs: open.thinkDeadline - open.race.openedAt,
      phase: 'think',
    };
  }
  return { deadline: null, totalMs: 0, phase: null };
}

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
  const pick = useRoom((state) => state.pick);
  const armBuzzers = useRoom((state) => state.armBuzzers);
  const buzz = useRoom((state) => state.buzz);
  const judge = useRoom((state) => state.judge);
  const selectAnswer = useRoom((state) => state.selectAnswer);
  const judgeSeat = useRoom((state) => state.judgeSeat);
  const continueGame = useRoom((state) => state.continueGame);
  const giveUp = useRoom((state) => state.giveUp);
  const chooseAnswerer = useRoom((state) => state.chooseAnswerer);
  const placeBid = useRoom((state) => state.placeBid);
  const passBid = useRoom((state) => state.passBid);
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
  // The board and the open question are one box, swapping in place: the cell picked names
  // its own theme and price, which the board already knows and never repeats to the client.
  const open = room.game?.open;
  const openTheme = open
    ? room.game?.rounds[room.game.roundIndex]?.themes[open.themeIndex]
    : undefined;
  const openQuestion = open ? openTheme?.questions[open.questionIndex] : undefined;
  // The stage's own border doubles as the answer clock — a conic-gradient ring drawn
  // around the card everything else (question, handoff, auction) sits inside, rather than
  // a number ticking down inside it.
  const {
    deadline: timerDeadline,
    totalMs: timerTotalMs,
    phase: timerPhase,
  } = activeTimer(open, room.rules);
  const timerStyle = useTimerRing(timerDeadline, timerTotalMs, URGENT_SECONDS * 1000);
  // Forces the ring to remount instead of merely re-rendering whenever it switches which
  // clock it is showing (D-56) — its own element, not the whole card, so the question
  // content sitting alongside it never remounts along with it.
  const timerKey = `${timerPhase}-${timerDeadline}`;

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
            {timerStyle ? (
              // Keyed by which clock is active (D-56): a fresh element every time it
              // switches, so its CSS animation always starts clean instead of a still-
              // running instance being nudged toward numbers meant for a different clock.
              <div
                key={timerKey}
                aria-hidden="true"
                className="sv-timer-ring pointer-events-none absolute inset-0 rounded-md"
                style={timerStyle}
              />
            ) : null}
            {room.phase === 'ended' ? (
              <EndScreen
                seats={room.seats}
                rounds={room.game?.rounds ?? []}
                role={role ?? 'watcher'}
              />
            ) : room.game && open?.kind === 'secret' && open.race === null ? (
              <SecretHandoff
                pickerSeat={room.game.pickerSeat}
                seats={room.seats}
                canChoose={isHost || (mySeat !== null && mySeat === room.game.pickerSeat)}
                onChoose={chooseAnswerer}
              />
            ) : room.game && open?.kind === 'stake' && open.stake && open.race === null ? (
              <StakeAuction
                seats={room.seats}
                stake={open.stake}
                mySeat={mySeat}
                isHost={isHost}
                onBid={placeBid}
                onPass={passBid}
              />
            ) : room.game && open && openTheme && openQuestion ? (
              <QuestionStage
                packId={room.packId}
                category={openTheme.name}
                value={openQuestion.price}
                kind={open.kind}
                prompt={open.prompt}
                options={open.options}
                shownAt={open.shownAt}
                race={open.race}
                lockedOut={open.lockedOut}
                falseStarts={open.falseStarts}
                wrongLabels={open.wrongLabels}
                reveal={open.reveal}
                mySeat={mySeat}
                onBuzz={buzz}
                onSelectAnswer={selectAnswer}
              />
            ) : room.game ? (
              <BoardStage
                game={room.game}
                mayPick={isHost || (mySeat !== null && mySeat === room.game.pickerSeat)}
                onPick={pick}
              />
            ) : (
              <LobbyStage
                roomId={room.roomId}
                pin={room.pin}
                ready={ready}
                players={room.seatCount}
                host={room.host}
                watchers={room.watchers}
              />
            )}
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
                onStart={start}
                onRemove={removeRoom}
                onOpenPack={() => onOpenPack(room.packId)}
                onReady={setReady}
                onArmBuzzers={armBuzzers}
                onJudge={judge}
                onJudgeSeat={judgeSeat}
                onContinue={continueGame}
                onGiveUp={giveUp}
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

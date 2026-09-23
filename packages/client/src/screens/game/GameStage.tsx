import type { RoomView } from '@svoyak/protocol';
import { BoardStage } from '@/screens/game/BoardStage';
import { EndScreen } from '@/screens/game/EndScreen';
import { LobbyStage } from '@/screens/game/LobbyStage';
import { QuestionStage } from '@/screens/game/QuestionStage';
import { SecretHandoff } from '@/screens/game/SecretHandoff';
import { StakeAuction } from '@/screens/game/StakeAuction';
import { useRoom } from '@/state/room';

/** What fills the table: the lobby before the start, the board between questions, the
 *  question itself (or the hand-over or auction that leads into it) while one is open, and
 *  the final standings once the game is over. */
export function GameStage({ room }: { room: RoomView }) {
  const role = useRoom((state) => state.role);
  const mySeat = useRoom((state) => state.seat);
  const pick = useRoom((state) => state.pick);
  const buzz = useRoom((state) => state.buzz);
  const selectAnswer = useRoom((state) => state.selectAnswer);
  const chooseAnswerer = useRoom((state) => state.chooseAnswerer);
  const placeBid = useRoom((state) => state.placeBid);
  const passBid = useRoom((state) => state.passBid);

  const isHost = role === 'host';
  const ready = room.seats.filter((seat) => seat.ready).length;
  // The board and the open question are one box, swapping in place: the cell picked names
  // its own theme and price, which the board already knows and never repeats to the client.
  const open = room.game?.open;
  const openTheme = open
    ? room.game?.rounds[room.game.roundIndex]?.themes[open.themeIndex]
    : undefined;
  const openQuestion = open ? openTheme?.questions[open.questionIndex] : undefined;

  return room.phase === 'ended' ? (
    <EndScreen seats={room.seats} rounds={room.game?.rounds ?? []} role={role ?? 'watcher'} />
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
  );
}

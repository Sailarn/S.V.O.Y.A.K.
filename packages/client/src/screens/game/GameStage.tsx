import { answererPrice, type RoomView, stepsRemain } from '@svoyak/protocol';
import { SECRET_KINDS } from '@svoyak/siq';
import { useEffect } from 'react';
import { armsAfterMedia } from '@/screens/game/armAfterMedia';
import { BoardEditor } from '@/screens/game/BoardEditor';
import { BoardStage, type CellAction } from '@/screens/game/BoardStage';
import { CellAnnounce } from '@/screens/game/CellAnnounce';
import { EndScreen } from '@/screens/game/EndScreen';
import { FinalStage } from '@/screens/game/FinalStage';
import { GiftCard } from '@/screens/game/GiftCard';
import { KindCard } from '@/screens/game/KindCard';
import { LobbyStage } from '@/screens/game/LobbyStage';
import { QuestionStage } from '@/screens/game/QuestionStage';
import { SecretHandoff } from '@/screens/game/SecretHandoff';
import { SecretPricePick } from '@/screens/game/SecretPricePick';
import { ShowStage } from '@/screens/game/ShowStage';
import { StakeAllStaking } from '@/screens/game/StakeAllStaking';
import { StakeAuction } from '@/screens/game/StakeAuction';
import { ModuleStage } from '@/screens/modules/ModuleStage';
import { useModuleName } from '@/screens/modules/moduleStageParts';
import { useHostEditing } from '@/state/hostEditing';
import { useRoom } from '@/state/room';

/** What fills the table: the lobby before the start, the show that opens each round, the
 *  board between questions, the
 *  question itself (or the hand-over, price, auction or stakes that lead into it) while one
 *  is open, and the final standings once the game is over. Whatever leads into a question
 *  gives way to the question the moment it is decided, so a question the host gave up on
 *  shows its answer rather than the step it was stopped at. */
export function GameStage({ room }: { room: RoomView }) {
  const role = useRoom((state) => state.role);
  const mySeat = useRoom((state) => state.seat);
  const pick = useRoom((state) => state.pick);
  const buzz = useRoom((state) => state.buzz);
  const passQuestion = useRoom((state) => state.passQuestion);
  const appeal = useRoom((state) => state.appeal);
  const selectAnswer = useRoom((state) => state.selectAnswer);
  const pointAnswer = useRoom((state) => state.pointAnswer);
  const submitAnswer = useRoom((state) => state.submitAnswer);
  const chooseAnswerer = useRoom((state) => state.chooseAnswerer);
  const choosePrice = useRoom((state) => state.choosePrice);
  const placeBid = useRoom((state) => state.placeBid);
  const passBid = useRoom((state) => state.passBid);
  const setStake = useRoom((state) => state.setStake);
  const armBuzzers = useRoom((state) => state.armBuzzers);
  const nextStep = useRoom((state) => state.nextStep);
  const controlMedia = useRoom((state) => state.controlMedia);
  const strikeTheme = useRoom((state) => state.strikeTheme);
  const chooseStriker = useRoom((state) => state.chooseStriker);
  const chooseFirst = useRoom((state) => state.chooseFirst);
  const setCell = useRoom((state) => state.setCell);
  const editingBoard = useHostEditing((state) => state.editing === 'board');
  const setEditing = useHostEditing((state) => state.setEditing);
  // Editing is a board-only mode: a question opening (the picker may still pick) ends it,
  // rather than leaving the host back in it once the question is over.
  const questionOpen = room.game?.open != null;
  useEffect(() => {
    if (questionOpen && editingBoard) setEditing(null);
  }, [questionOpen, editingBoard, setEditing]);
  const moduleName = useModuleName(room.packId, room.game?.open?.module?.ref ?? null);

  const isHost = role === 'host';
  const { game } = room;

  if (room.phase === 'ended') {
    return (
      <EndScreen
        seats={room.seats}
        rounds={game?.rounds ?? []}
        stats={room.stats}
        role={role ?? 'watcher'}
      />
    );
  }

  if (!game) {
    return (
      <LobbyStage
        roomId={room.roomId}
        pin={room.pin}
        ready={room.seats.filter((seat) => seat.ready).length}
        players={room.seatCount}
        host={room.host}
        watchers={room.watchers}
        voiceLink={room.voiceLink}
      />
    );
  }

  if (game.show) {
    return (
      <ShowStage
        packId={room.packId}
        game={game}
        show={game.show}
        seats={room.seats}
        stats={room.stats}
        isHost={isHost}
        voiceLink={room.voiceLink}
        onChooseFirst={chooseFirst}
      />
    );
  }

  // A pause freezes the players only: every control of theirs goes quiet, the host's stay.
  const frozen = game.pausedSince != null && !isHost;
  const isPicker = mySeat !== null && mySeat === game.pickerSeat && !frozen;
  const actingSeat = frozen ? null : mySeat;
  // The board and the open question are one box, swapping in place: the cell picked names
  // its own theme and price, which the board already knows and never repeats to the client.
  const open = game.open;
  const openTheme = open ? game.rounds[game.roundIndex]?.themes[open.themeIndex] : undefined;
  const openQuestion = open ? openTheme?.questions[open.questionIndex] : undefined;
  if (!open && game.rounds[game.roundIndex]?.kind === 'final') {
    return (
      <FinalStage
        game={game}
        seats={room.seats}
        mySeat={actingSeat}
        isHost={isHost}
        onStrike={strikeTheme}
        onChooseStriker={chooseStriker}
      />
    );
  }

  if (!open || !openTheme || !openQuestion) {
    if (isHost && editingBoard) return <BoardEditor game={game} onSetCell={setCell} />;
    const cellAction: CellAction =
      isHost || isPicker ? { kind: 'pick', onPick: pick } : { kind: 'none' };
    return <BoardStage game={game} cellAction={cellAction} />;
  }

  if (open.announcing && open.kindAnnounced) return <KindCard kind={open.kind} />;
  if (open.announcing) {
    return (
      <CellAnnounce
        theme={openTheme.name}
        {...(openTheme.comment ? { comment: openTheme.comment } : {})}
        price={openQuestion.price}
        {...(moduleName ? { module: moduleName } : {})}
      />
    );
  }

  // A cat with no question has nothing to show but who got what (D-85).
  // A module cell paints its own stage, from the question's start to the host's «Далі» after
  // it (D-153).
  if (open.module) {
    return (
      <ModuleStage
        room={room}
        open={open}
        module={open.module}
        role={role ?? 'watcher'}
        mySeat={mySeat}
      />
    );
  }
  if (open.kind === 'secretNoQuestion' && open.reveal && open.race?.winnerSeat != null) {
    const receiver = open.race.winnerSeat;
    return (
      <GiftCard
        name={room.seats.find((seat) => seat.seat === receiver)?.name ?? ''}
        amount={answererPrice(open, openQuestion.price)}
      />
    );
  }

  const undecided = open.reveal === null;
  const answerer = open.race?.winnerSeat ?? null;

  if (undecided && SECRET_KINDS.includes(open.kind) && open.race === null) {
    return (
      <SecretHandoff
        open={open}
        pickerSeat={game.pickerSeat}
        seats={room.seats}
        canChoose={isHost || isPicker}
        onChoose={chooseAnswerer}
      />
    );
  }

  if (undecided && open.secretPrice?.chosen === null && answerer !== null) {
    return (
      <SecretPricePick
        price={open.secretPrice}
        answererName={room.seats.find((seat) => seat.seat === answerer)?.name ?? ''}
        canChoose={isHost || (actingSeat !== null && actingSeat === answerer)}
        onChoose={choosePrice}
      />
    );
  }

  if (undecided && open.stake && open.race === null) {
    return (
      <StakeAuction
        seats={room.seats}
        stake={open.stake}
        mySeat={actingSeat}
        isHost={isHost}
        onBid={placeBid}
        onPass={passBid}
      />
    );
  }

  if (undecided && open.stakeAll && open.stakeAll.pending.length > 0) {
    return (
      <StakeAllStaking
        seats={room.seats}
        stakeAll={open.stakeAll}
        mySeat={actingSeat}
        onStake={setStake}
      />
    );
  }

  return (
    <QuestionStage
      // A new question starts on its own screen, never on the last one's answer view.
      key={`${game.roundIndex}:${open.themeIndex}:${open.questionIndex}`}
      packId={room.packId}
      category={open.secretTheme ?? openTheme.name}
      value={answererPrice(open, openQuestion.price)}
      open={open}
      paused={frozen}
      falseStart={{ on: room.rules.falseStart, ms: room.rules.falseStartSeconds * 1000 }}
      mySeat={mySeat}
      onBuzz={buzz}
      onPass={passQuestion}
      onAppeal={appeal}
      pausedSince={game.pausedSince ?? null}
      {...(isHost ? { onControlMedia: controlMedia } : {})}
      onSelectAnswer={selectAnswer}
      onPointAnswer={pointAnswer}
      seatNames={Object.fromEntries(room.seats.map((seat) => [seat.seat, seat.name]))}
      onSubmitAnswer={submitAnswer}
      {...(isHost
        ? {
            onMediaEnded: () => {
              if (game.pausedSince != null) return;
              if (stepsRemain(open)) nextStep();
              else if (armsAfterMedia({ open, paused: false })) armBuzzers();
            },
          }
        : {})}
    />
  );
}

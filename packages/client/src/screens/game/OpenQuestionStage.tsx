import {
  answererPrice,
  type BoardTheme,
  moduleUnderway,
  type OpenQuestion,
  type RoomView,
  stepsRemain,
} from '@svoyak/protocol';
import { SECRET_KINDS } from '@svoyak/siq';
import { armsAfterMedia } from '@/screens/game/armAfterMedia';
import { CellAnnounce } from '@/screens/game/CellAnnounce';
import { bannerCell, CellBanner } from '@/screens/game/CellBanner';
import { GiftCard } from '@/screens/game/GiftCard';
import { KindCard } from '@/screens/game/KindCard';
import { QuestionStage } from '@/screens/game/QuestionStage';
import { SecretHandoff } from '@/screens/game/SecretHandoff';
import { SecretPricePick } from '@/screens/game/SecretPricePick';
import { StakeAllStaking } from '@/screens/game/StakeAllStaking';
import { StakeAuction } from '@/screens/game/StakeAuction';
import { ModuleStage } from '@/screens/modules/ModuleStage';
import { useModuleName } from '@/screens/modules/moduleStageParts';
import { useRoom } from '@/state/room';

/** Who is looking at the open question, and what they may do now. */
export interface StageSeat {
  isHost: boolean;
  isPicker: boolean;
  /** This screen's seat; null for the host and the watchers. */
  mySeat: number | null;
  /** The seat that may act — none while a pause freezes the players. */
  actingSeat: number | null;
  frozen: boolean;
}

/** The open question, from its announcement to its answer: the card, the module's stage, or
 *  the hand-over, price, auction or stakes that lead into it, then the question itself. */
export function OpenQuestionStage({
  room,
  open,
  openTheme,
  openQuestion,
  seat,
}: {
  room: RoomView;
  open: OpenQuestion;
  openTheme: BoardTheme;
  openQuestion: { price: number };
  seat: StageSeat;
}) {
  const role = useRoom((state) => state.role);
  const buzz = useRoom((state) => state.buzz);
  const passQuestion = useRoom((state) => state.passQuestion);
  const appeal = useRoom((state) => state.appeal);
  const selectAnswer = useRoom((state) => state.selectAnswer);
  const pointAnswer = useRoom((state) => state.pointAnswer);
  const numberAnswer = useRoom((state) => state.numberAnswer);
  const submitAnswer = useRoom((state) => state.submitAnswer);
  const chooseAnswerer = useRoom((state) => state.chooseAnswerer);
  const choosePrice = useRoom((state) => state.choosePrice);
  const placeBid = useRoom((state) => state.placeBid);
  const passBid = useRoom((state) => state.passBid);
  const setStake = useRoom((state) => state.setStake);
  const skipWaiting = useRoom((state) => state.skipWaiting);
  const armBuzzers = useRoom((state) => state.armBuzzers);
  const nextStep = useRoom((state) => state.nextStep);
  const controlMedia = useRoom((state) => state.controlMedia);
  const moduleName = useModuleName(room.packId, open.module?.ref ?? null);
  const { isHost, isPicker, mySeat, actingSeat, frozen } = seat;
  const roundIndex = room.game?.roundIndex ?? 0;
  const pausedSince = room.game?.pausedSince ?? null;

  const undecided = open.reveal === null;
  const answerer = open.race?.winnerSeat ?? null;
  const cell = bannerCell(open, openTheme.name, openQuestion.price);

  if (open.announcing && open.kindAnnounced) {
    return (
      <CellBanner cell={cell}>
        <KindCard kind={open.kind} />
      </CellBanner>
    );
  }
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

  // A module cell paints its own stage, from the question's start — once its type's own steps
  // are done (D-193) — to the host's «Далі» after it (D-153).
  if (open.module && (open.reveal !== null || moduleUnderway(open))) {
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
  // A cat with no question has nothing to show but who got what (D-85).
  if (open.kind === 'secretNoQuestion' && open.reveal && open.race?.winnerSeat != null) {
    const receiver = open.race.winnerSeat;
    return (
      <GiftCard
        name={room.seats.find((seat) => seat.seat === receiver)?.name ?? ''}
        amount={answererPrice(open, openQuestion.price)}
      />
    );
  }

  if (undecided && SECRET_KINDS.includes(open.kind) && open.race === null) {
    return (
      <CellBanner cell={cell}>
        <SecretHandoff
          open={open}
          pickerSeat={room.game?.pickerSeat ?? null}
          seats={room.seats}
          canChoose={isHost || isPicker}
          onChoose={chooseAnswerer}
        />
      </CellBanner>
    );
  }

  if (undecided && open.secretPrice?.chosen === null && answerer !== null) {
    return (
      <CellBanner cell={cell}>
        <SecretPricePick
          price={open.secretPrice}
          canChoose={isHost || (actingSeat !== null && actingSeat === answerer)}
          onChoose={choosePrice}
        />
      </CellBanner>
    );
  }

  if (undecided && open.stake && open.race === null) {
    return (
      <CellBanner cell={cell}>
        <StakeAuction
          seats={room.seats}
          stake={open.stake}
          mySeat={actingSeat}
          isHost={isHost}
          onBid={placeBid}
          onPass={passBid}
        />
      </CellBanner>
    );
  }

  if (undecided && open.stakeAll && open.stakeAll.pending.length > 0) {
    return (
      <CellBanner cell={cell}>
        <StakeAllStaking
          // Somebody who left while it waited for their stake is still waited for.
          seats={[...room.seats, ...room.leftSeats]}
          stakeAll={open.stakeAll}
          mySeat={actingSeat}
          onStake={setStake}
          onSkip={isHost && pausedSince === null ? skipWaiting : undefined}
        />
      </CellBanner>
    );
  }

  return (
    <QuestionStage
      // A new question starts on its own screen, never on the last one's answer view.
      key={`${roundIndex}:${open.themeIndex}:${open.questionIndex}`}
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
      pausedSince={pausedSince}
      {...(isHost ? { onControlMedia: controlMedia } : {})}
      onSelectAnswer={selectAnswer}
      onPointAnswer={pointAnswer}
      onNumberAnswer={numberAnswer}
      seatNames={Object.fromEntries(room.seats.map((seat) => [seat.seat, seat.name]))}
      onSubmitAnswer={submitAnswer}
      {...(isHost
        ? {
            onMediaEnded: () => {
              if (pausedSince != null) return;
              if (stepsRemain(open)) nextStep();
              else if (armsAfterMedia({ open, paused: false })) armBuzzers();
            },
          }
        : {})}
    />
  );
}

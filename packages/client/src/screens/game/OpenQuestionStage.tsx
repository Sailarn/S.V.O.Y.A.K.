import {
  answererPrice,
  type BoardTheme,
  moduleUnderway,
  type OpenQuestion,
  type RoomView,
} from '@svoyak/protocol';
import { SECRET_KINDS } from '@svoyak/siq';
import { CellAnnounce } from '@/screens/game/CellAnnounce';
import { bannerCell, CellBanner } from '@/screens/game/CellBanner';
import { GiftCard } from '@/screens/game/GiftCard';
import { KindCard } from '@/screens/game/KindCard';
import { QuestionStage } from '@/screens/game/QuestionStage';
import { SecretHandoff } from '@/screens/game/SecretHandoff';
import { SecretPricePick } from '@/screens/game/SecretPricePick';
import { StakeAllStaking } from '@/screens/game/StakeAllStaking';
import { StakeAuction } from '@/screens/game/StakeAuction';
import type { StageCommands } from '@/screens/game/stageCommands';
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
  /** This screen's line is open: a press now would arrive. */
  online: boolean;
}

/** The open question, from its announcement to its answer: the card, the module's stage, or
 *  the hand-over, price, auction or stakes that lead into it, then the question itself. */
export function OpenQuestionStage({
  room,
  open,
  openTheme,
  openQuestion,
  seat,
  commands,
  onMediaEnded,
}: {
  room: RoomView;
  open: OpenQuestion;
  openTheme: BoardTheme;
  openQuestion: { price: number };
  seat: StageSeat;
  commands: StageCommands;
  /** Every clip the step on screen waits for has played: only whoever moves the question on
   *  listens. */
  onMediaEnded?: () => void;
}) {
  const role = useRoom((state) => state.role);
  const moduleName = useModuleName(room.packId, open.module?.ref ?? null);
  const { isHost, isPicker, mySeat, actingSeat, frozen, online } = seat;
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
          onChoose={commands.chooseAnswerer}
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
          onChoose={commands.choosePrice}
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
          onBid={commands.placeBid}
          onPass={commands.passBid}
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
          onStake={commands.setStake}
          onSkip={isHost && pausedSince === null ? commands.skipWaiting : undefined}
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
      {...(open.priceDrops ? { fullValue: openQuestion.price } : {})}
      open={open}
      paused={frozen}
      falseStart={{ on: room.rules.falseStart, ms: room.rules.falseStartSeconds * 1000 }}
      mySeat={mySeat}
      online={online}
      onBuzz={commands.buzz}
      onPass={commands.passQuestion}
      onAppeal={commands.appeal}
      pausedSince={pausedSince}
      {...(isHost ? { onControlMedia: commands.controlMedia } : {})}
      onSelectAnswer={commands.selectAnswer}
      onPointAnswer={commands.pointAnswer}
      onNumberAnswer={commands.numberAnswer}
      seatNames={Object.fromEntries(room.seats.map((seat) => [seat.seat, seat.name]))}
      onSubmitAnswer={commands.submitAnswer}
      {...(onMediaEnded ? { onMediaEnded } : {})}
    />
  );
}

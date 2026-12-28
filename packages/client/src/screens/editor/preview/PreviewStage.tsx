import type { RoomView } from '@svoyak/protocol';
import { useRef } from 'react';
import { useTimerRing } from '@/lib/useTimerRing';
import { activeTimer } from '@/screens/game/activeTimer';
import { OpenQuestionStage } from '@/screens/game/OpenQuestionStage';
import { PlayersStrip } from '@/screens/game/PlayersStrip';
import { answeringSeat, seatAnswers } from '@/screens/game/seatAnswers';
import { NO_COMMANDS } from '@/screens/game/stageCommands';
import { TurnLine } from '@/screens/game/TurnLine';
import { markedTurn } from '@/screens/game/turnNow';

/** The seconds left at which the clock's ring turns red, as in the game. */
const URGENT_MS = 5_000;

/** The table as the player in `seat` has it in a game: the stage in its clock's ring, and the
 *  seats under it. */
export function PreviewStage({
  room,
  seat,
  onMediaEnded,
}: {
  room: RoomView;
  seat: number;
  onMediaEnded: () => void;
}) {
  const { game } = room;
  const open = game?.open;
  const theme = open ? game?.rounds[game.roundIndex]?.themes[open.themeIndex] : undefined;
  const question = open ? theme?.questions[open.questionIndex] : undefined;
  const clock = activeTimer(game, room.rules);
  const ringRef = useRef<HTMLDivElement>(null);
  useTimerRing(ringRef, clock, URGENT_MS);
  if (!open || !theme || !question) return null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2">
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden rounded-md border border-line-subtle bg-(image:--surface-table) p-3">
        {clock.deadline !== null ? (
          <div
            ref={ringRef}
            aria-hidden="true"
            className="sv-timer-ring pointer-events-none absolute inset-0 rounded-md"
          />
        ) : null}
        <TurnLine room={room} isHost={false} mySeat={seat} />
        <div className="flex min-h-0 min-w-0 flex-1">
          <OpenQuestionStage
            room={room}
            open={open}
            openTheme={theme}
            openQuestion={question}
            seat={{
              isHost: false,
              isPicker: seat === game?.pickerSeat,
              mySeat: seat,
              actingSeat: seat,
              frozen: false,
              online: true,
            }}
            commands={NO_COMMANDS}
            onMediaEnded={onMediaEnded}
          />
        </div>
      </div>
      <PlayersStrip
        seats={room.seats}
        seatCount={room.seatCount}
        mySeat={seat}
        turn={markedTurn(room)}
        answers={seatAnswers(open)}
        answeringSeat={answeringSeat(open)}
      />
    </div>
  );
}
